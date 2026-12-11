/** Shared by server and browser: tell invented account names from chosen ones. */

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
