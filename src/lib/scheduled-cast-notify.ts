import * as webpush from "web-push";
import { getDb } from "@/lib/db";
import { safeFetchPublicUrl } from "@/lib/safe-public-fetch";

let vapidReady = false;
function initVapid(): boolean {
  if (vapidReady) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails("mailto:hello@homiehouse.lol", pub, priv);
  vapidReady = true;
  return true;
}

/**
 * Best-effort push to every device a user has subscribed, used when a
 * scheduled cast could not go out (for example its posting key expired).
 * The scheduled casts page always shows the same message, so a missing push
 * subscription or a push-service error is logged and never thrown.
 */
export async function notifyScheduledCastProblem(
  fid: number,
  body: string,
): Promise<void> {
  try {
    if (!initVapid()) return;
    const { rows } = await getDb().query(
      `SELECT id, subscription FROM push_subscriptions WHERE user_fid = $1 LIMIT 10`,
      [fid],
    );
    const payload = JSON.stringify({
      title: "A scheduled cast needs you",
      body,
      url: "/scheduled",
    });
    for (const row of rows) {
      try {
        const endpoint = new URL(row.subscription.endpoint);
        if (endpoint.protocol !== "https:") continue;
        const details = webpush.generateRequestDetails(row.subscription, payload, {
          TTL: 86_400,
          urgency: "normal",
        });
        await safeFetchPublicUrl(endpoint, {
          method: "POST",
          headers: details.headers,
          body: details.body,
          maxRedirects: 0,
          maxBytes: 16 * 1024,
          timeoutMs: 5000,
        });
      } catch (error) {
        console.warn(
          `[scheduled-casts] push to fid=${fid} failed:`,
          (error as Error)?.message,
        );
      }
    }
  } catch (error) {
    console.warn(
      `[scheduled-casts] could not notify fid=${fid}:`,
      (error as Error)?.message,
    );
  }
}
