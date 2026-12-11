"use client";

/**
 * Display names for Hypersnap accounts.
 *
 * Native Hypersnap accounts have no @username, so until a USER_DATA_ADD
 * display name reaches the network, profile lookups only return placeholders
 * such as "fid:4294967437". A name the user chose is kept locally as
 * "pending" until it has been published, retried automatically, and never
 * overwritten by a placeholder from the network.
 */

import { getStoredSignerKey } from "@/lib/client-auth";
import { publishDisplayName } from "@/lib/profile-publish";

const PENDING_KEY = "hh_pending_display_name";

/** True for names the network or our API invent when an account has none. */
export function isPlaceholderName(
  name: string | null | undefined,
  fid?: number | null,
): boolean {
  const value = (name ?? "").trim();
  if (!value) return true;
  if (/^unknown user$/i.test(value)) return true;
  // "fid:4294967437", "FID 4294967437", "user_4294967437", "!4294967437", or a bare number.
  if (/^(?:fid[:#\s]?\s*|user_|!|#)?\d+$/i.test(value)) return true;
  // The account's own ID number on its own line counts too.
  return fid != null && value === String(fid);
}

/** First name in the list that is a real, chosen name. */
export function pickDisplayName(
  fid: number | null | undefined,
  ...candidates: Array<string | null | undefined>
): string {
  for (const candidate of candidates) {
    if (!isPlaceholderName(candidate, fid)) return candidate!.trim();
  }
  return "";
}

interface PendingName {
  fid: number;
  name: string;
  attempts: number;
  lastAttempt: number;
}

function readPending(): PendingName | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    const value = raw ? JSON.parse(raw) : null;
    return value &&
      Number.isSafeInteger(value.fid) &&
      typeof value.name === "string"
      ? value
      : null;
  } catch {
    return null;
  }
}

export function getPendingDisplayName(fid: number): string | null {
  const pending = readPending();
  return pending && pending.fid === fid ? pending.name : null;
}

export function setPendingDisplayName(fid: number, name: string): void {
  try {
    localStorage.setItem(
      PENDING_KEY,
      JSON.stringify({ fid, name: name.trim(), attempts: 0, lastAttempt: 0 }),
    );
  } catch {
    /* storage may be blocked in private browsing */
  }
}

export function clearPendingDisplayName(fid: number): void {
  try {
    if (readPending()?.fid === fid) localStorage.removeItem(PENDING_KEY);
  } catch {
    /* ignore */
  }
}

/** Keep the local profile's display name in step with what the user chose. */
function saveLocalDisplayName(fid: number, name: string): void {
  try {
    const raw = localStorage.getItem("hh_profile");
    const profile = raw ? JSON.parse(raw) : null;
    if (!profile || Number(profile.fid) !== fid || profile.displayName === name)
      return;
    localStorage.setItem(
      "hh_profile",
      JSON.stringify({ ...profile, displayName: name }),
    );
    window.dispatchEvent(new Event("hh:profile:updated"));
  } catch {
    /* ignore */
  }
}

/**
 * Publish a display name now. On failure it stays pending and is retried
 * later by `retryPendingDisplayName`; the local profile shows it either way.
 */
export async function saveDisplayName(
  fid: number,
  name: string,
): Promise<{ ok: true } | { ok: false; error: string; pending: true }> {
  setPendingDisplayName(fid, name);
  saveLocalDisplayName(fid, name.trim());
  const signerKey = getStoredSignerKey();
  if (!signerKey)
    return {
      ok: false,
      error: "Posting access is not set up on this device yet.",
      pending: true,
    };
  const result = await publishDisplayName(fid, name, signerKey);
  if (result.ok) {
    clearPendingDisplayName(fid);
    return { ok: true };
  }
  return { ok: false, error: result.error, pending: true };
}

/** Minutes between automatic retries, by attempt number (capped at the last). */
const RETRY_DELAYS_MIN = [0, 1, 2, 5, 15, 60];

/** Retry a pending display name if one is due. Safe to call often. */
export async function retryPendingDisplayName(fid: number): Promise<boolean> {
  const pending = readPending();
  if (!pending || pending.fid !== fid) return false;
  const delayMs =
    RETRY_DELAYS_MIN[Math.min(pending.attempts, RETRY_DELAYS_MIN.length - 1)] *
    60_000;
  if (Date.now() - pending.lastAttempt < delayMs) return false;
  const signerKey = getStoredSignerKey();
  if (!signerKey) return false;
  try {
    localStorage.setItem(
      PENDING_KEY,
      JSON.stringify({
        ...pending,
        attempts: pending.attempts + 1,
        lastAttempt: Date.now(),
      }),
    );
  } catch {
    /* ignore */
  }
  const result = await publishDisplayName(fid, pending.name, signerKey);
  if (!result.ok) return false;
  clearPendingDisplayName(fid);
  window.dispatchEvent(new Event("hh:profile:updated"));
  return true;
}
