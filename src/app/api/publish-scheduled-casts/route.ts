import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { publishWithStoredKey } from '@/lib/scheduled-cast-publisher';
import { ensureScheduledCastColumns } from '@/lib/scheduled-casts-schema';
import { storedSignerStatus } from '@/lib/scheduled-cast-signer';
import { notifyScheduledCastProblem } from '@/lib/scheduled-cast-notify';
import {
  nextOccurrence,
  parseRecurrence,
  seriesHasEnded,
  type CastRecurrence,
} from '@/lib/cast-recurrence';

function scheduledCastAuthorization(req: NextRequest): NextResponse | undefined {
  const authHeader = req.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || cronSecret.length < 32) {
    return NextResponse.json({ ok: false, error: 'Service unavailable' }, { status: 503 });
  }
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
}

const KEY_EXPIRED_ONCE =
  "Your posting key expired before this cast went out, so it wasn't posted. Renew posting in Homiehouse, then tap Post now.";
const KEY_EXPIRED_SERIES =
  "Your posting key expired, so this repeating cast is paused. Renew posting in Homiehouse, then tap Resume.";
const MAX_SERIES_FAILURES = 3;

function preview(text: string): string {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length > 60 ? `${clean.slice(0, 57)}…` : clean;
}

function recurrenceOf(cast: any): CastRecurrence | null {
  if (!cast.recurrence) return null;
  try {
    const raw =
      typeof cast.recurrence === "string"
        ? JSON.parse(cast.recurrence)
        : cast.recurrence;
    return parseRecurrence(raw);
  } catch {
    return null;
  }
}

/**
 * The posting key stored with this cast no longer works. Never drop it
 * silently: the row keeps a plain-language reason for the scheduled page, and
 * the user gets a push where they have one.
 */
async function handleExpiredKey(cast: any, recurring: boolean) {
  if (recurring) {
    await sql`
      UPDATE scheduled_casts
      SET status = 'paused', pause_reason = 'key_expired', signer_uuid = 'cleared',
          error_message = ${KEY_EXPIRED_SERIES}
      WHERE id = ${cast.id}
    `;
  } else {
    await sql`
      UPDATE scheduled_casts
      SET status = 'failed', signer_uuid = 'cleared', error_message = ${KEY_EXPIRED_ONCE}
      WHERE id = ${cast.id}
    `;
  }
  await notifyScheduledCastProblem(
    Number(cast.user_fid),
    recurring
      ? `Your repeating cast "${preview(cast.text)}" is paused because your posting key expired. Open Homiehouse to renew it and resume.`
      : `Your scheduled cast "${preview(cast.text)}" didn't post because your posting key expired. Open Homiehouse to renew it.`,
  );
}

/** Move a recurring series to its next time, or finish it. */
async function advanceSeries(
  cast: any,
  rule: CastRecurrence,
  now: Date,
  outcome: { castHash: string } | { error: string },
) {
  const posted = Number(cast.occurrence_count || 0) + ("castHash" in outcome ? 1 : 0);
  const failures = "castHash" in outcome ? 0 : Number(cast.failure_count || 0) + 1;
  const lastHash = "castHash" in outcome ? outcome.castHash : cast.last_cast_hash ?? null;
  const lastPublishedAt = "castHash" in outcome ? now.toISOString() : cast.last_published_at ?? null;
  const errorMessage = "error" in outcome ? `The last post didn't go out: ${outcome.error}` : null;

  // If the cron was down for a while, post once and skip ahead rather than
  // flooding the feed with every missed time.
  const from = new Date(Math.max(now.getTime(), new Date(cast.scheduled_time).getTime()));
  const next = nextOccurrence(rule, from);

  if (seriesHasEnded(next, posted, cast.recurrence_end_at, cast.recurrence_max_count)) {
    await sql`
      UPDATE scheduled_casts
      SET status = 'published', signer_uuid = 'cleared', occurrence_count = ${posted},
          failure_count = ${failures}, last_cast_hash = ${lastHash},
          last_published_at = ${lastPublishedAt}::timestamptz,
          published_at = ${lastPublishedAt}::timestamptz, cast_hash = ${lastHash},
          error_message = ${errorMessage}
      WHERE id = ${cast.id}
    `;
    return;
  }

  if (failures >= MAX_SERIES_FAILURES) {
    const message = `This repeating cast is paused after ${failures} posts in a row didn't go out. Last error: ${"error" in outcome ? outcome.error : "unknown"}. Tap Resume to try again.`;
    await sql`
      UPDATE scheduled_casts
      SET status = 'paused', pause_reason = 'failures', signer_uuid = 'cleared',
          failure_count = ${failures}, error_message = ${message}
      WHERE id = ${cast.id}
    `;
    await notifyScheduledCastProblem(
      Number(cast.user_fid),
      `Your repeating cast "${preview(cast.text)}" is paused because it couldn't post ${failures} times in a row.`,
    );
    return;
  }

  await sql`
    UPDATE scheduled_casts
    SET status = 'pending', scheduled_time = ${next.toISOString()}::timestamptz,
        occurrence_count = ${posted}, failure_count = ${failures},
        last_cast_hash = ${lastHash}, last_published_at = ${lastPublishedAt}::timestamptz,
        error_message = ${errorMessage}
    WHERE id = ${cast.id}
  `;
}

async function handlePublishScheduledCasts(req: NextRequest) {
  try {
    const denied = scheduledCastAuthorization(req);
    if (denied) return denied;

    await ensureScheduledCastColumns();

    const now = new Date();
    const nowIso = now.toISOString();

    // Atomically claim rows by flipping status to 'processing' before publishing.
    // This prevents duplicate publishes if two cron invocations overlap.
    const scheduledCasts = await sql`
      UPDATE scheduled_casts
      SET status = 'processing'
      WHERE status = 'pending' AND scheduled_time <= ${nowIso}::timestamptz
      RETURNING *
    `;

    console.log(`[scheduled-casts] claimed ${scheduledCasts.length} casts to publish`);

    const results = [];

    for (const cast of scheduledCasts) {
      const rule = recurrenceOf(cast);
      const recurring = !!cast.recurrence;

      if (recurring && !rule) {
        await sql`
          UPDATE scheduled_casts
          SET status = 'paused', pause_reason = 'invalid', signer_uuid = 'cleared',
              error_message = ${"This repeating cast's settings couldn't be read. Edit its repeat settings, then tap Resume."}
          WHERE id = ${cast.id}
        `;
        results.push({ id: cast.id, success: false, error: "invalid recurrence" });
        continue;
      }

      if (cast.signer_expires_at && new Date(cast.signer_expires_at) <= now) {
        await handleExpiredKey(cast, recurring);
        results.push({ id: cast.id, success: false, error: "posting key expired" });
        continue;
      }

      try {
        const castHash = await publishWithStoredKey(cast);

        if (rule) {
          await advanceSeries(cast, rule, now, { castHash });
        } else {
          await sql`
            UPDATE scheduled_casts
            SET status = 'published', signer_uuid = 'cleared', published_at = ${nowIso}::timestamptz, cast_hash = ${castHash}, error_message = NULL
            WHERE id = ${cast.id}
          `;
        }

        results.push({ id: cast.id, success: true, cast_hash: castHash });
      } catch (error: any) {
        console.error(`[scheduled-casts] error publishing ${cast.id}:`, error.message);

        // A rejected post is most often a key that expired or was removed.
        // Tell that apart from a node hiccup so the user gets the right fix.
        const keyStatus = await storedSignerStatus(Number(cast.user_fid), cast.signer_uuid);
        if (keyStatus === "inactive") {
          await handleExpiredKey(cast, recurring);
          results.push({ id: cast.id, success: false, error: "posting key expired" });
          continue;
        }

        if (rule) {
          await advanceSeries(cast, rule, now, { error: error.message });
        } else {
          await sql`
            UPDATE scheduled_casts
            SET status = 'failed', signer_uuid = 'cleared', error_message = ${error.message}
            WHERE id = ${cast.id}
          `;
        }

        results.push({ id: cast.id, success: false, error: error.message });
      }
    }

    return NextResponse.json({ ok: true, processed: results.length, results });
  } catch (error: any) {
    console.error('Error in publish-scheduled-casts:', error);
    return NextResponse.json({ ok: false, error: error.message || 'Unknown error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return handlePublishScheduledCasts(req);
}

export async function POST(req: NextRequest) {
  return handlePublishScheduledCasts(req);
}

export async function PUT(req: NextRequest) {
  try {
    const denied = scheduledCastAuthorization(req);
    if (denied) return denied;

    const body = await req.json();
    const { id, fid } = body;

    if (!id || !fid) {
      return NextResponse.json({ ok: false, error: 'Missing id or fid' }, { status: 400 });
    }

    const userFid = Number(fid);
    if (!userFid || isNaN(userFid)) {
      return NextResponse.json({ ok: false, error: 'Invalid fid' }, { status: 400 });
    }

    await ensureScheduledCastColumns();
    // Repeating casts post on their own schedule; this manual path is one-time only.
    const rows = await sql`
      SELECT * FROM scheduled_casts
      WHERE id = ${id} AND user_fid = ${userFid} AND status = 'pending' AND recurrence IS NULL
    `;

    if (!rows.length) {
      return NextResponse.json(
        { ok: false, error: 'Scheduled cast not found or not pending' },
        { status: 404 }
      );
    }

    const cast = rows[0];
    try {
      const castHash = await publishWithStoredKey(cast);

      await sql`
        UPDATE scheduled_casts
        SET status = 'published', signer_uuid = 'cleared', published_at = NOW(), cast_hash = ${castHash}, error_message = NULL
        WHERE id = ${id}
      `;

      return NextResponse.json({
        ok: true,
        cast_hash: castHash,
        message: 'Cast published successfully',
      });
    } catch (error: any) {
      await sql`
        UPDATE scheduled_casts
        SET status = 'failed', signer_uuid = 'cleared', error_message = ${error.message}
        WHERE id = ${id}
      `;
      return NextResponse.json(
        { ok: false, error: `Failed to publish cast: ${error.message}` },
        { status: 500 }
      );
    }
  } catch (error: any) {
    console.error('Error in publish-scheduled-casts PUT:', error);
    return NextResponse.json(
      { ok: false, error: error.message || 'Unknown error' },
      { status: 500 }
    );
  }
}
