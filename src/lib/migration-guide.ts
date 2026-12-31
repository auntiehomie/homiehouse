export const MIGRATION_GUIDE_KEY = "hh_migration_guide_v1";
export const OPEN_MIGRATION_GUIDE = "hh:open:migration-guide";

/**
 * Pages where a first-time visitor is trying to use the social app, so the guide
 * may open by itself. The home page, lessons and shared casts stay readable; the
 * Getting started button is there on every page.
 */
const GUIDE_PAGES = [
  "feed",
  "compose",
  "notifications",
  "messages",
  "friends",
  "lists",
  "scheduled",
  "settings",
];

export function guideOpensOn(pathname: string): boolean {
  return GUIDE_PAGES.includes(pathname.split("/")[1] ?? "");
}

/** Existing accounts should not be interrupted by a new visitor introduction. */
export function shouldShowMigrationGuide(
  storage: Pick<Storage, "getItem">,
): boolean {
  try {
    if (storage.getItem(MIGRATION_GUIDE_KEY)) return false;
    const raw = storage.getItem("hh_profile");
    if (!raw) return true;
    const profile = JSON.parse(raw);
    return !(Number.isSafeInteger(profile?.fid) && profile.fid > 0);
  } catch {
    return true;
  }
}

export function dismissMigrationGuide(storage: Pick<Storage, "setItem">): void {
  try {
    storage.setItem(MIGRATION_GUIDE_KEY, "dismissed");
  } catch {
    /* Browsing still works when storage is blocked. */
  }
}
