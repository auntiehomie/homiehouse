/**
 * Pure helpers for hiding muted accounts. Shared by the client (feeds,
 * notifications page, badge) and the server (push digests).
 */

export interface MuteSets { fids: Set<number>; usernames: Set<string> }

const normUser = (value: unknown) => typeof value === 'string' && value.trim() ? value.replace(/^@/, '').toLowerCase() : null;
const toFid = (value: unknown) => {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
};

/** True when an author/user object (or bare username) belongs to a muted account. */
export function isAuthorMuted(author: any, muted: MuteSets): boolean {
  if (!author) return false;
  if (typeof author !== 'object') {
    const username = normUser(author);
    return Boolean(username && muted.usernames.has(username));
  }
  const fid = toFid(author.fid);
  if (fid !== null && muted.fids.has(fid)) return true;
  const username = normUser(author.username);
  return Boolean(username && muted.usernames.has(username));
}

const PERSON_LIST_KEYS = ['actors', 'reactions', 'follows', 'users'] as const;
const personOf = (entry: any) => entry?.user ?? entry;

/**
 * Remove muted people from notifications. Grouped notifications (several
 * people liked/recast/followed) keep the people who aren't muted and are
 * dropped only when nobody is left. Replies, mentions and quotes from a muted
 * author are dropped.
 */
export function filterMutedNotifications<T>(notifications: T[], muted: MuteSets): T[] {
  if (!muted.fids.size && !muted.usernames.size) return notifications;
  const out: T[] = [];
  for (const original of Array.isArray(notifications) ? notifications : []) {
    const n: any = original;
    if (!n || typeof n !== 'object') continue;
    let next: any = n;
    let hadGroup = false;
    let remaining = 0;

    for (const key of PERSON_LIST_KEYS) {
      if (!Array.isArray(n[key]) || n[key].length === 0) continue;
      hadGroup = true;
      const kept = n[key].filter((entry: any) => !isAuthorMuted(personOf(entry), muted));
      remaining += kept.length;
      if (kept.length !== n[key].length) {
        next = { ...next, [key]: kept };
        if (typeof n.actorCount === 'number' && key === 'actors') next.actorCount = Math.max(kept.length, n.actorCount - (n[key].length - kept.length));
        if (typeof n.count === 'number') next.count = Math.max(kept.length, n.count - (n[key].length - kept.length));
      }
    }

    const singles = [n.actor, n.user].filter(Boolean);
    if (hadGroup) {
      if (remaining === 0) continue;
      // Re-point the headline actor if it was a muted person.
      if (n.actor && isAuthorMuted(n.actor, muted)) next = { ...next, actor: personOf((next.actors ?? next.reactions ?? next.follows ?? next.users)[0]) };
      if (n.user && isAuthorMuted(n.user, muted)) next = { ...next, user: personOf((next.actors ?? next.reactions ?? next.follows ?? next.users)[0]) };
    } else if (singles.some(person => isAuthorMuted(person, muted))) {
      continue;
    }

    const type = String(n.type || '').toLowerCase();
    const authoredByActor = /reply|replies|mention|quote/.test(type);
    if (authoredByActor && isAuthorMuted(n.cast?.author, muted)) continue;
    if (!hadGroup && !singles.length && isAuthorMuted(n.cast?.author, muted)) continue;

    out.push(next as T);
  }
  return out;
}

/** Build lookup sets from muted account rows. */
export function muteSetsFrom(accounts: { fid: number; username?: string | null }[]): MuteSets {
  return {
    fids: new Set(accounts.map(a => a.fid)),
    usernames: new Set(accounts.map(a => normUser(a.username)).filter((u): u is string => Boolean(u))),
  };
}
