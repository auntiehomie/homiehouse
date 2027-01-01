import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { rateLimit } from '@/lib/ratelimit';
import { verifyFarcasterSignerAuth, verifyFarcasterSignerKey } from '@/lib/auth';
import { AuthError } from '@/lib/errors';
import { encryptSignerKey } from '@/lib/signer-crypto';
import { castTypeForText } from '@/lib/cast-text';
import { ensureScheduledCastColumns } from '@/lib/scheduled-casts-schema';
import { signerKeyExpiry } from '@/lib/scheduled-cast-signer';
import {
  firstOccurrence,
  localTimeOf,
  nextOccurrence,
  parseEnds,
  parseRecurrence,
  RecurrenceError,
  seriesHasEnded,
  type CastRecurrence,
} from '@/lib/cast-recurrence';

/** Never send the stored (encrypted) posting key back to the browser. */
function publicRow(row: any) {
  if (!row) return row;
  const { signer_uuid: _signer, ...rest } = row;
  return rest;
}

function validateText(text: unknown): string | null {
  if (typeof text !== 'string' || !text.trim()) return 'Cast text is required';
  try { castTypeForText(text); } catch (error) { return (error as Error).message; }
  return null;
}

function badRequest(error: string) {
  return NextResponse.json({ ok: false, error }, { status: 400 });
}

function formatExpiry(date: Date, timeZone?: string): string {
  try {
    const options: Intl.DateTimeFormatOptions = {
      month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
      timeZone: timeZone || 'UTC', timeZoneName: 'short',
    };
    return date.toLocaleString('en-US', options);
  } catch {
    return date.toISOString();
  }
}

/**
 * Read the repeat settings from a request. The posting time of a series is
 * the local time of the first post the user picked, in their time zone.
 */
function readRecurrence(
  body: any,
  start: Date,
): { rule: CastRecurrence; endAt: Date | null; maxCount: number | null; first: Date } | null {
  if (!body?.recurrence) return null;
  const raw = body.recurrence;
  const timeZone = typeof raw.timeZone === 'string' ? raw.timeZone : '';
  const rule = parseRecurrence({
    frequency: raw.frequency,
    days: raw.days,
    timeZone,
    time: typeof raw.time === 'string' ? raw.time : (timeZone ? safeLocalTime(start, timeZone) : undefined),
  });
  const { endAt, maxCount } = parseEnds(raw.ends, rule.timeZone);
  const first = firstOccurrence(rule, start);
  if (endAt && first > endAt) {
    throw new RecurrenceError('The end date is before the first post. Pick a later end date.');
  }
  return { rule, endAt, maxCount, first };
}

function safeLocalTime(start: Date, timeZone: string): string | undefined {
  try { return localTimeOf(start, timeZone); } catch { return undefined; }
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'unknown';
    const { success: rateLimitOk } = await rateLimit(`schedule-cast:${ip}`, 10, 3600);

    if (!rateLimitOk) {
      return NextResponse.json(
        { ok: false, error: 'Rate limited. Try again later.' },
        { status: 429 }
      );
    }

    // Verify auth via signer key headers
    const authFid = await verifyFarcasterSignerAuth(req);

    const body = await req.json();
    const { text, fid, embeds = [], scheduled_time, channelKey } = body;

    if (!text || !fid || !scheduled_time) {
      return NextResponse.json(
        { ok: false, error: 'Missing required fields: text, fid, scheduled_time' },
        { status: 400 }
      );
    }

    const textError = validateText(text);
    if (textError) return badRequest(textError);

    const userFid = Number(fid);
    if (!userFid || isNaN(userFid)) {
      return NextResponse.json({ ok: false, error: 'Invalid fid' }, { status: 400 });
    }

    // Verify the authenticated FID matches
    if (authFid !== userFid) {
      return NextResponse.json(
        { ok: false, error: 'FID does not match authenticated user' },
        { status: 403 }
      );
    }

    const scheduledDate = new Date(scheduled_time);
    if (!Number.isFinite(scheduledDate.getTime()) || scheduledDate <= new Date()) {
      return badRequest('Scheduled time must be in the future');
    }

    let series: ReturnType<typeof readRecurrence>;
    try {
      series = readRecurrence(body, scheduledDate);
    } catch (error) {
      if (error instanceof RecurrenceError) return badRequest(error.message);
      throw error;
    }

    const channelId = channelKey || null;
    const embedsJson = JSON.stringify(Array.isArray(embeds) ? embeds : []);
    const scheduledAt = (series ? series.first : scheduledDate).toISOString();

    // Scheduled publishing requires explicit signer custody. Verify the
    // supplied key independently of the scoped session before encrypting it.
    const signerKey = req.headers.get('x-signer-key');
    if (!signerKey) {
      return NextResponse.json(
        { ok: false, error: 'Signer key required to schedule casts' },
        { status: 401 }
      );
    }
    await verifyFarcasterSignerKey(userFid, signerKey);

    // Posting keys can expire. A one-time cast set after that would never
    // post, so say so now instead of failing later.
    const keyExpiresAt = await signerKeyExpiry(userFid, signerKey);
    if (!series && keyExpiresAt && new Date(scheduledAt) >= keyExpiresAt) {
      return badRequest(
        `Your posting key expires ${formatExpiry(keyExpiresAt, body?.timeZone)}, before this cast would go out. Pick an earlier time, or renew posting and schedule it again.`,
      );
    }

    await ensureScheduledCastColumns();
    const encryptedKey = encryptSignerKey(signerKey);
    const recurrenceJson = series ? JSON.stringify(series.rule) : null;
    const endAtIso = series?.endAt ? series.endAt.toISOString() : null;
    const maxCount = series?.maxCount ?? null;
    const keyExpiresIso = keyExpiresAt ? keyExpiresAt.toISOString() : null;

    const rows = await sql`
      INSERT INTO scheduled_casts
        (user_fid, signer_uuid, text, embeds, channel_id, scheduled_time, status,
         recurrence, recurrence_end_at, recurrence_max_count, signer_expires_at)
      VALUES (${userFid}, ${encryptedKey}, ${text}, ${embedsJson}::jsonb, ${channelId}, ${scheduledAt}::timestamptz, 'pending',
         ${recurrenceJson}::jsonb, ${endAtIso}::timestamptz, ${maxCount}, ${keyExpiresIso}::timestamptz)
      RETURNING *
    `;

    const keyNote = series && keyExpiresAt
      ? ` It will pause when your posting key expires ${formatExpiry(keyExpiresAt, series.rule.timeZone)}, and you can renew and resume it then.`
      : '';

    return NextResponse.json({
      ok: true,
      scheduled_cast: publicRow(rows[0]),
      key_expires_at: keyExpiresIso,
      message: (series ? 'Repeating cast scheduled.' : 'Cast scheduled.') + keyNote,
    });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error('Error in schedule-cast POST:', error?.message ?? error);
    return NextResponse.json(
      { ok: false, error: error?.message || 'Failed to schedule cast' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    // Verify auth via signer key headers
    const authFid = await verifyFarcasterSignerAuth(req);

    const { searchParams } = new URL(req.url);
    const fidParam = searchParams.get('fid');

    if (!fidParam) {
      return NextResponse.json(
        { ok: false, error: 'fid is required' },
        { status: 400 }
      );
    }

    const userFid = Number(fidParam);
    if (!userFid || isNaN(userFid)) {
      return NextResponse.json({ ok: false, error: 'Invalid fid' }, { status: 400 });
    }

    // Verify the authenticated FID matches
    if (authFid !== userFid) {
      return NextResponse.json(
        { ok: false, error: 'FID does not match authenticated user' },
        { status: 403 }
      );
    }

    await ensureScheduledCastColumns();
    const rows = await sql`
      SELECT * FROM scheduled_casts
      WHERE user_fid = ${userFid} AND status IN ('pending', 'processing', 'failed', 'paused')
      ORDER BY scheduled_time ASC
    `;

    return NextResponse.json({ ok: true, scheduled_casts: rows.map(publicRow) });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error('Error in schedule-cast GET:', error?.message ?? error);
    return NextResponse.json(
      { ok: false, error: error?.message || 'Failed to fetch scheduled casts' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    // Verify auth via signer key headers
    const authFid = await verifyFarcasterSignerAuth(req);

    const body = await req.json();
    const { id, fid } = body;
    const action = body.action ?? 'mark_published';

    if (!id || !fid) {
      return NextResponse.json({ ok: false, error: 'Missing id or fid' }, { status: 400 });
    }

    const userFid = Number(fid);
    if (!userFid || isNaN(userFid)) {
      return NextResponse.json({ ok: false, error: 'Invalid fid' }, { status: 400 });
    }

    // Verify the authenticated FID matches
    if (authFid !== userFid) {
      return NextResponse.json(
        { ok: false, error: 'FID does not match authenticated user' },
        { status: 403 }
      );
    }

    await ensureScheduledCastColumns();

    if (action === 'mark_published') {
      // Used after "Post now" on a failed one-time cast.
      const castHash = body.cast_hash || null;
      const rows = await sql`
        UPDATE scheduled_casts
        SET status = 'published', signer_uuid = 'cleared', published_at = NOW(), cast_hash = ${castHash}
        WHERE id = ${id}::uuid AND user_fid = ${userFid} AND status IN ('pending', 'failed')
          AND recurrence IS NULL
        RETURNING *
      `;
      if (rows.length === 0) {
        return NextResponse.json({ ok: false, error: 'Scheduled cast not found' }, { status: 404 });
      }
      return NextResponse.json({ ok: true, cast_hash: castHash });
    }

    const found = await sql`
      SELECT * FROM scheduled_casts WHERE id = ${id}::uuid AND user_fid = ${userFid}
    `;
    const row = found[0];
    if (!row || !['pending', 'paused', 'failed'].includes(row.status)) {
      return NextResponse.json(
        { ok: false, error: 'Scheduled cast not found, already posted, or posting right now' },
        { status: 404 }
      );
    }

    if (action === 'pause') {
      if (!row.recurrence || row.status !== 'pending') {
        return badRequest('Only an active repeating cast can be paused.');
      }
      const rows = await sql`
        UPDATE scheduled_casts
        SET status = 'paused', pause_reason = 'user', signer_uuid = 'cleared', error_message = NULL
        WHERE id = ${id}::uuid AND user_fid = ${userFid} AND status = 'pending'
        RETURNING *
      `;
      if (!rows.length) return NextResponse.json({ ok: false, error: 'Scheduled cast changed. Refresh and try again.' }, { status: 409 });
      return NextResponse.json({ ok: true, scheduled_cast: publicRow(rows[0]) });
    }

    if (action === 'resume') {
      if (!row.recurrence || row.status !== 'paused') {
        return badRequest('Only a paused repeating cast can be resumed.');
      }
      // Resuming always takes the current posting key, so a key that expired
      // while the series was paused is replaced by the renewed one.
      const signerKey = req.headers.get('x-signer-key');
      if (!signerKey) {
        return NextResponse.json(
          { ok: false, error: 'Turn on posting in Homiehouse, then tap Resume again.' },
          { status: 401 }
        );
      }
      await verifyFarcasterSignerKey(userFid, signerKey);
      let rule: CastRecurrence;
      try {
        rule = parseRecurrence(typeof row.recurrence === 'string' ? JSON.parse(row.recurrence) : row.recurrence);
      } catch {
        return badRequest("This cast's repeat settings couldn't be read. Edit them, then resume.");
      }
      const next = nextOccurrence(rule, new Date());
      if (seriesHasEnded(next, Number(row.occurrence_count || 0), row.recurrence_end_at, row.recurrence_max_count)) {
        return badRequest('This repeating cast has reached its end. Edit its end setting to keep it going.');
      }
      const keyExpiresAt = await signerKeyExpiry(userFid, signerKey);
      const encryptedKey = encryptSignerKey(signerKey);
      const keyExpiresIso = keyExpiresAt ? keyExpiresAt.toISOString() : null;
      const rows = await sql`
        UPDATE scheduled_casts
        SET status = 'pending', pause_reason = NULL, error_message = NULL, failure_count = 0,
            signer_uuid = ${encryptedKey}, signer_expires_at = ${keyExpiresIso}::timestamptz,
            scheduled_time = ${next.toISOString()}::timestamptz
        WHERE id = ${id}::uuid AND user_fid = ${userFid} AND status = 'paused'
        RETURNING *
      `;
      if (!rows.length) return NextResponse.json({ ok: false, error: 'Scheduled cast changed. Refresh and try again.' }, { status: 409 });
      return NextResponse.json({ ok: true, scheduled_cast: publicRow(rows[0]), key_expires_at: keyExpiresIso });
    }

    if (action === 'edit') {
      if (row.status === 'failed') {
        return badRequest("This cast didn't post. Tap Post now, or delete it and schedule it again.");
      }
      const text = body.text ?? row.text;
      const textError = validateText(text);
      if (textError) return badRequest(textError);

      const wantsRecurring = body.recurrence === undefined ? !!row.recurrence : !!body.recurrence;
      if (wantsRecurring !== !!row.recurrence && row.status !== 'pending') {
        return badRequest('Resume this cast first, then change whether it repeats.');
      }

      const start = body.scheduled_time ? new Date(body.scheduled_time) : new Date(row.scheduled_time);
      if (!Number.isFinite(start.getTime())) return badRequest('Scheduled time is not valid');

      let scheduledTime: Date;
      let recurrenceJson: string | null = null;
      let endAtIso: string | null = null;
      let maxCount: number | null = null;

      if (wantsRecurring) {
        let rule: CastRecurrence;
        let endAt: Date | null;
        try {
          if (body.recurrence) {
            const series = readRecurrence(body, start);
            if (!series) return badRequest('Repeat settings are missing.');
            ({ rule, endAt, maxCount } = series);
          } else {
            rule = parseRecurrence(typeof row.recurrence === 'string' ? JSON.parse(row.recurrence) : row.recurrence);
            endAt = row.recurrence_end_at ? new Date(row.recurrence_end_at) : null;
            maxCount = row.recurrence_max_count ?? null;
          }
        } catch (error) {
          if (error instanceof RecurrenceError) return badRequest(error.message);
          throw error;
        }
        const now = new Date();
        scheduledTime = start > now ? firstOccurrence(rule, start) : nextOccurrence(rule, now);
        if (seriesHasEnded(scheduledTime, Number(row.occurrence_count || 0), endAt, maxCount)) {
          return badRequest('With these settings the series has already ended. Pick a later end.');
        }
        recurrenceJson = JSON.stringify(rule);
        endAtIso = endAt ? endAt.toISOString() : null;
      } else {
        if (start <= new Date()) return badRequest('Scheduled time must be in the future');
        if (row.signer_expires_at && start >= new Date(row.signer_expires_at)) {
          return badRequest(
            `Your posting key expires ${formatExpiry(new Date(row.signer_expires_at), body?.timeZone)}, before this time. Pick an earlier time, or schedule it again after renewing posting.`,
          );
        }
        scheduledTime = start;
      }

      const rows = await sql`
        UPDATE scheduled_casts
        SET text = ${text}, scheduled_time = ${scheduledTime.toISOString()}::timestamptz,
            recurrence = ${recurrenceJson}::jsonb, recurrence_end_at = ${endAtIso}::timestamptz,
            recurrence_max_count = ${maxCount}
        WHERE id = ${id}::uuid AND user_fid = ${userFid} AND status = ${row.status}
        RETURNING *
      `;
      if (!rows.length) return NextResponse.json({ ok: false, error: 'Scheduled cast changed. Refresh and try again.' }, { status: 409 });
      return NextResponse.json({ ok: true, scheduled_cast: publicRow(rows[0]) });
    }

    return badRequest('Unknown action');
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error('Error in schedule-cast PATCH:', error?.message ?? error);
    return NextResponse.json(
      { ok: false, error: error?.message || 'Failed to update scheduled cast' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    // Verify auth via signer key headers
    const authFid = await verifyFarcasterSignerAuth(req);

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const fidParam = searchParams.get('fid');

    if (!fidParam) {
      return NextResponse.json({ ok: false, error: 'Missing fid parameter' }, { status: 400 });
    }

    const userFid = Number(fidParam);
    if (!userFid || isNaN(userFid)) {
      return NextResponse.json({ ok: false, error: 'Invalid fid' }, { status: 400 });
    }

    // Verify the authenticated FID matches
    if (authFid !== userFid) {
      return NextResponse.json(
        { ok: false, error: 'FID does not match authenticated user' },
        { status: 403 }
      );
    }

    await ensureScheduledCastColumns();
    const cancelAll = searchParams.get('cancelAll') === 'true';
    if (cancelAll) {
      const cancelled = await sql`
        UPDATE scheduled_casts
        SET status = 'cancelled', signer_uuid = 'cleared'
        WHERE user_fid = ${userFid}
          AND status IN ('pending', 'processing', 'failed')
          AND scheduled_time <= NOW()
          AND recurrence IS NULL
        RETURNING id
      `;
      return NextResponse.json({ ok: true, cancelled: cancelled.length });
    }

    if (!id) {
      return NextResponse.json({ ok: false, error: 'Missing id parameter' }, { status: 400 });
    }

    const rows = await sql`
      UPDATE scheduled_casts
      SET status = 'cancelled', signer_uuid = 'cleared'
      WHERE id = ${id} AND user_fid = ${userFid}
        AND status IN ('pending', 'processing', 'failed', 'paused')
      RETURNING *
    `;

    if (rows.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Cast not found, already published, or already cancelled' },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, message: 'Scheduled cast cancelled' });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error('Error in schedule-cast DELETE:', error?.message ?? error);
    return NextResponse.json(
      { ok: false, error: error?.message || 'Failed to cancel scheduled cast' },
      { status: 500 }
    );
  }
}
