import { track } from "@vercel/analytics";

/**
 * Custom events for Vercel Analytics (Events panel). One place so the names
 * stay consistent and nothing personal is ever sent: no FIDs, usernames, cast
 * text or hashes, only coarse labels.
 */

export type HHEvent =
  | "sign_in"
  | "cast_posted"
  | "join_cta_clicked"
  | "course_started"
  | "course_completed"
  | "quiz_passed"
  | "hh2_earned"
  | "link_shared"
  | "hook_answered"
  | "course_progress"
  | "wallet_browser_handoff";

type Props = Record<string, string | number | boolean | null>;

const MAX_VALUE = 64;

export function sanitizeProps(
  props?: Record<string, unknown>,
): Props | undefined {
  if (!props) return undefined;
  const out: Props = {};
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined) continue;
    if (typeof value === "string") out[key] = value.slice(0, MAX_VALUE);
    else if (typeof value === "number" && Number.isFinite(value))
      out[key] = value;
    else if (typeof value === "boolean" || value === null) out[key] = value;
  }
  return out;
}

/** Fire-and-forget; analytics must never break the app. */
export function trackEvent(name: HHEvent, props?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  try {
    track(name, sanitizeProps(props));
  } catch {
    /* ignore */
  }
}
