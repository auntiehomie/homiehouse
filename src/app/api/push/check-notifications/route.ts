import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/ratelimit";
import { getDb } from "@/lib/db";
import * as webpush from "web-push";
import { verifyCronSecret } from "@/lib/auth";
import { AuthError } from "@/lib/errors";
import { safeFetchPublicUrl } from "@/lib/safe-public-fetch";
import {
  fetchCastsByFid,
  fetchFeed,
  fetchNotifications,
} from "@/lib/hypersnap";
import {
  ensureCastAlertTable,
  ensurePushTable,
  MAX_CAST_ALERTS,
} from "@/lib/push-storage";
import {
  DEFAULT_PUSH_PREFERENCES,
  parsePushPreferences,
} from "@/lib/push-preferences";
import { selectPushDigest } from "@/lib/push-events";
import { mutedAccountsByUser } from "@/lib/mutes";
import {
  filterMutedNotifications,
  isAuthorMuted,
  muteSetsFrom,
} from "@/lib/mute-filter";

export const maxDuration = 60;
let vapidInitialized = false;
function initVapid() {
  if (vapidInitialized) return;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) throw new Error("VAPID keys not configured");
  webpush.setVapidDetails("mailto:hello@homiehouse.lol", pub, priv);
  vapidInitialized = true;
}

export async function GET(req: NextRequest) {
  try {
    verifyCronSecret(req, process.env.CRON_SECRET);
  } catch (error) {
    if (!(error instanceof AuthError)) throw error;
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  }
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!(await rateLimit(`push-check-notifications:${ip}`, 30, 60)).success) {
    return NextResponse.json({ error: "Rate limited" }, { status: 429 });
  }
  try {
    initVapid();
  } catch {
    console.error("[push/check] VAPID keys are not configured; no pushes sent");
    return NextResponse.json({
      ok: true,
      sent: 0,
      errors: 0,
      note: "VAPID not configured",
    });
  }

  const db = getDb();
  await ensurePushTable(db);
  const { rows: subs } = await db.query(
    `SELECT id, user_fid, subscription, preferences, last_notified_at, last_cast_notified_at
     FROM push_subscriptions WHERE processing_until IS NULL OR processing_until < NOW() ORDER BY COALESCE(processing_until, created_at), id LIMIT 100`,
  );
  // Belled authors per account, and one author-feed read per author per run.
  await ensureCastAlertTable(db);
  const userFids = [...new Set(subs.map((sub) => sub.user_fid))];
  const { rows: alertRows } = userFids.length
    ? await db.query(
        `SELECT user_fid, target_fid FROM push_cast_alerts WHERE user_fid = ANY($1::bigint[]) ORDER BY created_at`,
        [userFids],
      )
    : { rows: [] as { user_fid: number; target_fid: number }[] };
  const alertsByUser = new Map<number, Set<number>>();
  for (const row of alertRows) {
    const set = alertsByUser.get(row.user_fid) ?? new Set<number>();
    if (set.size < MAX_CAST_ALERTS) set.add(row.target_fid);
    alertsByUser.set(row.user_fid, set);
  }
  // Muted accounts never trigger a push, even for belled authors.
  const mutesByUser = await mutedAccountsByUser(userFids).catch(() => null);
  if (!mutesByUser)
    return NextResponse.json(
      { error: "Mute preferences unavailable" },
      { status: 503 },
    );
  const authorCasts = new Map<number, Promise<unknown[]>>();
  const castsBy = (authorFid: number) => {
    if (!authorCasts.has(authorFid))
      authorCasts.set(authorFid, fetchCastsByFid(authorFid, 10));
    return authorCasts.get(authorFid)!;
  };
  let sent = 0;
  let errors = 0;
  const deadline = Date.now() + 30_000;
  for (const sub of subs) {
    if (Date.now() > deadline) break;
    const { rows: claimed } = await db.query(
      `UPDATE push_subscriptions
      SET processing_until = NOW() + INTERVAL '2 minutes'
      WHERE id = $1 AND (processing_until IS NULL OR processing_until < NOW()) RETURNING id`,
      [sub.id],
    );
    if (!claimed.length) continue;
    try {
      const preferences =
        parsePushPreferences(sub.preferences) || DEFAULT_PUSH_PREFERENCES;
      const alertFids = alertsByUser.get(sub.user_fid) ?? new Set<number>();
      const [notificationResult, castResult] = await Promise.allSettled([
        fetchNotifications({ fid: sub.user_fid, limit: 25 }),
        Promise.all([
          preferences.newCasts
            ? fetchFeed({
                feed_type: "following",
                fid: sub.user_fid,
                limit: 25,
              })
            : Promise.resolve({ casts: [] }),
          ...[...alertFids].map((authorFid) => castsBy(authorFid)),
        ]).then(([feed, ...byAuthor]) => ({
          casts: Array.isArray(feed?.casts)
            ? [...feed.casts, ...byAuthor.flat()]
            : null,
        })),
      ]);
      const notifications =
        notificationResult.status === "fulfilled"
          ? (notificationResult.value?.notifications ??
            notificationResult.value?.data?.notifications)
          : null;
      const notificationOk =
        Array.isArray(notifications) &&
        notificationResult.status === "fulfilled" &&
        notificationResult.value?._source !== "empty";
      const castOk =
        castResult.status === "fulfilled" &&
        Array.isArray(castResult.value?.casts);
      if (!notificationOk || !castOk) {
        errors++;
        console.warn(
          `[push/check] fid=${sub.user_fid} source failed notifications=${notificationOk} casts=${castOk}`,
        );
      }
      // Independent sources can deliver independently. A failed source never advances its watermark.
      const muteSets = muteSetsFrom(mutesByUser.get(sub.user_fid) ?? []);
      const digest = selectPushDigest(
        notificationOk ? filterMutedNotifications(notifications, muteSets) : [],
        (castOk && castResult.status === "fulfilled"
          ? (castResult.value.casts ?? [])
          : []
        ).filter((cast: any) => !isAuthorMuted(cast?.author, muteSets)),
        preferences,
        new Date(sub.last_notified_at).toISOString(),
        new Date(sub.last_cast_notified_at).toISOString(),
        sub.user_fid,
        alertFids,
      );
      if (digest.payload) {
        const endpoint = new URL(sub.subscription.endpoint);
        if (endpoint.protocol !== "https:")
          throw new Error("Push endpoint must use HTTPS");
        const details = webpush.generateRequestDetails(
          sub.subscription,
          JSON.stringify(digest.payload),
          { TTL: 300, urgency: "normal" },
        );
        const response = await safeFetchPublicUrl(endpoint, {
          method: "POST",
          headers: details.headers,
          body: details.body,
          maxRedirects: 0,
          maxBytes: 16 * 1024,
          timeoutMs: 5000,
        });
        if (response.status === 404 || response.status === 410) {
          console.warn(
            `[push/check] fid=${sub.user_fid} subscription expired (${response.status}); removing`,
          );
          await db.query("DELETE FROM push_subscriptions WHERE id = $1", [
            sub.id,
          ]);
          continue;
        }
        if (!response.ok) {
          errors++;
          const detail = (
            (await response.text?.().catch(() => "")) ?? ""
          ).slice(0, 200);
          // Subscribed with a different VAPID public key: it can never succeed. The
          // device resubscribes with the current key next time the app opens.
          if (detail.includes("VapidPkHashMismatch")) {
            console.warn(
              `[push/check] fid=${sub.user_fid} subscription uses an old VAPID key; removing`,
            );
            await db.query("DELETE FROM push_subscriptions WHERE id = $1", [
              sub.id,
            ]);
            continue;
          }
          console.error(
            `[push/check] fid=${sub.user_fid} push service ${endpoint.host} returned ${response.status}: ${detail}`,
          );
          continue;
        }
        sent++;
      }
      await db.query(
        `UPDATE push_subscriptions SET last_notified_at = GREATEST(last_notified_at, $2::timestamptz),
        last_cast_notified_at = GREATEST(last_cast_notified_at, $3::timestamptz) WHERE id = $1`,
        [sub.id, digest.notificationWatermark, digest.castWatermark],
      );
    } catch (error) {
      errors++;
      console.error(
        `[push/check] fid=${sub.user_fid} delivery failed:`,
        error instanceof Error ? error.message : error,
      );
    } finally {
      // Keep a last-processed time for fair scheduling beyond the bounded batch.
      await db.query(
        "UPDATE push_subscriptions SET processing_until = NOW() WHERE id = $1",
        [sub.id],
      );
    }
  }
  if (subs.length || sent || errors)
    console.log(
      `[push/check] subscriptions=${subs.length} sent=${sent} errors=${errors}`,
    );
  return NextResponse.json(
    { ok: true, sent, errors },
    { headers: { "Cache-Control": "no-store" } },
  );
}
