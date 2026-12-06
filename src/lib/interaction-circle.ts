import { fetchNotifications, fetchUserCastsPage, hypersnapFetch } from '@/lib/hypersnap';

/**
 * Community = the people a viewer actually interacts with, derived from
 * Hypersnap node data only. Every signal is a public protocol action
 * (reply, mention, quote, like, recast) in either direction.
 */

export type InteractionKind = 'replied' | 'mentioned' | 'quoted' | 'liked' | 'recasted' | 'replied_to_you' | 'mentioned_you' | 'quoted_you' | 'liked_yours' | 'recasted_yours';

export const INTERACTION_WEIGHTS: Record<InteractionKind, number> = {
  replied: 3,
  quoted: 2.5,
  mentioned: 2,
  recasted: 1.5,
  liked: 1,
  replied_to_you: 3,
  quoted_you: 2.5,
  mentioned_you: 2,
  recasted_yours: 1,
  liked_yours: 0.75,
};

const DAY = 86_400_000;
const HALF_LIFE_DAYS = 30;
const FARCASTER_EPOCH_MS = 1_609_459_200_000;

export interface InteractionEvent { fid: number; kind: InteractionKind; at: number | null }
export interface CircleMember { fid: number; score: number; counts: Partial<Record<InteractionKind, number>> }

const validFid = (value: unknown): number | null => {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
};

/** ISO strings, unix ms, unix seconds, or Farcaster-epoch seconds (hub messages). */
export function toMs(value: unknown): number | null {
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
    const asNum = Number(value);
    return Number.isFinite(asNum) ? toMs(asNum) : null;
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  if (value > 1e12) return value;
  const unixMs = value * 1000;
  // Hub timestamps are seconds since 2021-01-01; they're too small to be a plausible unix time.
  return unixMs < FARCASTER_EPOCH_MS ? FARCASTER_EPOCH_MS + unixMs : unixMs;
}

/** Outbound signals from the viewer's own recent casts. */
export function eventsFromOwnCasts(casts: any[]): InteractionEvent[] {
  const events: InteractionEvent[] = [];
  for (const cast of Array.isArray(casts) ? casts : []) {
    const at = toMs(cast?.timestamp);
    const parent = validFid(cast?.parent_author?.fid);
    if (parent) events.push({ fid: parent, kind: 'replied', at });
    const mentioned = new Set<number>();
    for (const profile of Array.isArray(cast?.mentioned_profiles) ? cast.mentioned_profiles : []) {
      const fid = validFid(profile?.fid); if (fid) mentioned.add(fid);
    }
    for (const raw of Array.isArray(cast?.mentions) ? cast.mentions : []) {
      const fid = validFid(raw); if (fid) mentioned.add(fid);
    }
    mentioned.forEach(fid => events.push({ fid, kind: 'mentioned', at }));
    for (const embed of Array.isArray(cast?.embeds) ? cast.embeds : []) {
      const fid = validFid(embed?.cast?.author?.fid ?? embed?.cast_id?.fid ?? embed?.castId?.fid);
      if (fid) events.push({ fid, kind: 'quoted', at });
    }
  }
  return events;
}

/** Outbound likes/recasts from hub reaction messages. */
export function eventsFromReactions(rows: any[], kind: 'liked' | 'recasted'): InteractionEvent[] {
  const events: InteractionEvent[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const message = row?.data ?? row?.message?.data ?? row;
    const body = message?.reaction_body ?? message?.reactionBody ?? row?.reaction_body ?? row?.reactionBody;
    const target = body?.target_cast_id ?? body?.targetCastId ?? body?.target?.cast_id ?? body?.target?.castId;
    const fid = validFid(target?.fid ?? row?.cast?.author?.fid);
    if (fid) events.push({ fid, kind, at: toMs(message?.timestamp ?? row?.reaction_timestamp ?? row?.timestamp) });
  }
  return events;
}

/** Inbound signals: people who reply to, mention, quote, like or recast the viewer. */
export function eventsFromNotifications(notifications: any[]): InteractionEvent[] {
  const events: InteractionEvent[] = [];
  for (const n of Array.isArray(notifications) ? notifications : []) {
    const type = String(n?.type || '').toLowerCase();
    const at = toMs(n?.most_recent_timestamp ?? n?.cast?.timestamp ?? n?.timestamp);
    if (type === 'reply' || type === 'mention' || type === 'quote') {
      const fid = validFid(n?.cast?.author?.fid);
      const kind: InteractionKind = type === 'reply' ? 'replied_to_you' : type === 'quote' ? 'quoted_you' : 'mentioned_you';
      if (fid) events.push({ fid, kind, at });
    } else if (type === 'likes' || type === 'recasts' || type === 'like' || type === 'recast') {
      const kind: InteractionKind = type.startsWith('like') ? 'liked_yours' : 'recasted_yours';
      for (const reaction of Array.isArray(n?.reactions) ? n.reactions : []) {
        const fid = validFid(reaction?.user?.fid);
        if (fid) events.push({ fid, kind, at: toMs(reaction?.timestamp) ?? at });
      }
    }
  }
  return events;
}

/** Recency-weighted, per-person interaction score. Reciprocal relationships get a boost. */
export function scoreCircle(events: InteractionEvent[], viewerFid: number, now = Date.now(), size = 24): CircleMember[] {
  const members = new Map<number, CircleMember & { outbound: boolean; inbound: boolean }>();
  for (const event of events) {
    if (event.fid === viewerFid) continue;
    const ageDays = event.at === null ? HALF_LIFE_DAYS : Math.max(0, (now - event.at) / DAY);
    const decay = Math.pow(0.5, ageDays / HALF_LIFE_DAYS);
    const entry = members.get(event.fid) ?? { fid: event.fid, score: 0, counts: {}, outbound: false, inbound: false };
    entry.score += INTERACTION_WEIGHTS[event.kind] * decay;
    entry.counts[event.kind] = (entry.counts[event.kind] ?? 0) + 1;
    if (event.kind.endsWith('_you') || event.kind.endsWith('_yours')) entry.inbound = true; else entry.outbound = true;
    members.set(event.fid, entry);
  }
  return [...members.values()]
    .map(({ outbound, inbound, ...member }) => ({ ...member, score: member.score * (outbound && inbound ? 1.5 : 1) }))
    .sort((a, b) => b.score - a.score || a.fid - b.fid)
    .slice(0, size);
}

const LABELS: Record<InteractionKind, [string, string]> = {
  replied: ['you replied to them', 'replies to them'],
  mentioned: ['you mentioned them', 'mentions of them'],
  quoted: ['you quoted them', 'quotes of them'],
  liked: ['you liked their cast', 'likes on their casts'],
  recasted: ['you recast them', 'recasts of them'],
  replied_to_you: ['they replied to you', 'replies to you'],
  mentioned_you: ['they mentioned you', 'mentions of you'],
  quoted_you: ['they quoted you', 'quotes of you'],
  liked_yours: ['they liked your cast', 'likes on your casts'],
  recasted_yours: ['they recast you', 'recasts of you'],
};

export function describeMember(member: CircleMember, rank: number): string[] {
  const parts = (Object.entries(member.counts) as [InteractionKind, number][])
    .sort((a, b) => INTERACTION_WEIGHTS[b[0]] * b[1] - INTERACTION_WEIGHTS[a[0]] * a[1])
    .slice(0, 3)
    .map(([kind, n]) => (n === 1 ? LABELS[kind][0] : `${n} ${LABELS[kind][1]}`));
  return [`In your community (#${rank} by recent interactions)`, ...(parts.length ? [`Recently: ${parts.join(', ')}`] : [])];
}

async function reactionRows(fid: number, reactionType: '1' | '2'): Promise<any[]> {
  try {
    const query = new URLSearchParams({ fid: String(fid), reaction_type: reactionType, limit: '100', reverse: 'true' });
    const response = await hypersnapFetch(`/v1/reactionsByFid?${query}`, { cache: 'no-store' }, 4000);
    const rows = response?.messages ?? response?.reactions ?? response?.result ?? [];
    return Array.isArray(rows) ? rows : [];
  } catch { return []; }
}

const circleCache = new Map<number, { members: CircleMember[]; expires: number }>();

/** Build (or reuse) the viewer's interaction circle. Every source is best-effort. */
export async function getInteractionCircle(viewerFid: number): Promise<CircleMember[]> {
  const hit = circleCache.get(viewerFid);
  if (hit && hit.expires > Date.now()) return hit.members;
  const [own, likes, recasts, notifications] = await Promise.all([
    fetchUserCastsPage(viewerFid, 100).then(d => d?.casts ?? []).catch(() => []),
    reactionRows(viewerFid, '1'),
    reactionRows(viewerFid, '2'),
    fetchNotifications({ fid: viewerFid, limit: 50 })
      .then(d => d?.notifications ?? d?.data?.notifications ?? []).catch(() => []),
  ]);
  const members = scoreCircle([
    ...eventsFromOwnCasts(own),
    ...eventsFromReactions(likes, 'liked'),
    ...eventsFromReactions(recasts, 'recasted'),
    ...eventsFromNotifications(notifications),
  ], viewerFid);
  circleCache.delete(viewerFid);
  circleCache.set(viewerFid, { members, expires: Date.now() + 10 * 60_000 });
  if (circleCache.size > 500) circleCache.delete(circleCache.keys().next().value!);
  return members;
}

export const MIN_CIRCLE_SIZE = 3;
const PER_MEMBER = 15;

// Shared across concurrent feed requests on this worker.
const memberPages = new Map<number, { casts: any[]; until: number }>();
const pendingPages = new Map<number, Promise<any[]>>();
async function memberPage(fid: number) {
  const cached = memberPages.get(fid);
  if (cached && cached.until > Date.now()) return cached.casts;
  const pending = pendingPages.get(fid);
  if (pending) return pending;
  if (pendingPages.size >= 12) throw new Error('Circle feed busy');
  const read = fetchUserCastsPage(fid, PER_MEMBER).then(page => {
    const casts = page?.casts ?? [];
    memberPages.delete(fid);
    memberPages.set(fid, { casts, until: Date.now() + 30_000 });
    if (memberPages.size > 512) memberPages.delete(memberPages.keys().next().value!);
    return casts;
  }).finally(() => pendingPages.delete(fid));
  pendingPages.set(fid, read);
  return read;
}

/**
 * Chronological feed of the circle's recent casts. The cursor is the oldest
 * timestamp already shown, so pages never repeat.
 */
export async function fetchCircleFeed(members: CircleMember[], options: { limit?: number; cursor?: string | null } = {}) {
  const limit = Math.max(1, Math.min(options.limit ?? 30, 50));
  const before = options.cursor?.startsWith('circle:') ? Number(options.cursor.slice(7)) : Infinity;
  const rank = new Map(members.map((m, i) => [m.fid, i + 1]));
  const byFid = new Map(members.map(m => [m.fid, m]));

  const pages: any[][] = new Array(members.length).fill([]);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(6, members.length) }, async () => {
    while (next < members.length) {
      const i = next++;
      try { pages[i] = await memberPage(members[i].fid); } catch { pages[i] = []; }
    }
  }));

  const seen = new Set<string>();
  const candidates = pages.flat().filter(cast => {
    const hash = cast?.hash; const at = toMs(cast?.timestamp);
    if (!hash || seen.has(hash) || at === null || at >= before) return false;
    if (!byFid.has(cast?.author?.fid)) return false;
    seen.add(hash); return true;
  }).sort((a, b) => (toMs(b.timestamp) ?? 0) - (toMs(a.timestamp) ?? 0));

  const page = candidates.slice(0, limit).map(cast => {
    const member = byFid.get(cast.author.fid)!;
    return { ...cast, community_ranking: { version: 'community-circle-v1', score: member.score, reasons: describeMember(member, rank.get(member.fid)!), exploration: false } };
  });
  const oldest = page.length ? toMs(page[page.length - 1].timestamp) : null;
  const cursor = candidates.length > limit && oldest ? `circle:${oldest}` : null;
  return { casts: page, cursor };
}
