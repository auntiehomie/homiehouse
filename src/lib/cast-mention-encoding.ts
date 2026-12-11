/**
 * Turn "@username" text into real Farcaster mentions before signing a cast.
 *
 * On the protocol a mention is not text: the CastAdd body carries `mentions`
 * (FIDs) and `mentions_positions` (UTF-8 byte offsets into the text), and the
 * "@username" itself is removed from the text. A cast that only contains the
 * literal "@alice" text does not tag or notify anyone. This is the inverse of
 * `castTextWithMentions` in cast-mentions.ts, which re-inserts them on read.
 */

/** Hub validation rejects casts with more than 10 mentions. */
export const MAX_CAST_MENTIONS = 10;

/**
 * Farcaster usernames: lowercase letters, digits and hyphens, optionally with
 * dotted suffixes for ENS-style names (alice.eth, bob.base.eth). The lookbehind
 * keeps emails ("me@example.com") and "@@" from matching.
 */
const MENTION_PATTERN =
  /(?<![\w@.])@([a-z0-9][a-z0-9-]{0,63}(?:\.[a-z0-9-]+)*)/gi;

/**
 * "@fid:N" mentions an account by number. Native Hypersnap accounts have no
 * username, so this is how they get tagged; no lookup is needed.
 */
const FID_MENTION_PATTERN = /(?<![\w@.])@fid:(\d{1,20})\b/gi;

/** Matches either form; group 1 = FID for "@fid:N", group 2 = username. */
const ANY_MENTION_PATTERN =
  /(?<![\w@.])@(?:fid:(\d{1,20})\b|([a-z0-9][a-z0-9-]{0,63}(?:\.[a-z0-9-]+)*))/gi;

export interface EncodedMentions {
  text: string;
  mentions: number[];
  mentionsPositions: number[];
}

export type MentionResolver = (
  username: string,
) => Promise<number | null | undefined>;

const encoder = new TextEncoder();

/** Lowercased, de-duplicated usernames that look like mentions in the text. */
export function findMentionUsernames(text: string): string[] {
  const names = new Set<string>();
  // "@fid:N" is not a username; don't look up "fid".
  const withoutFidMentions = text.replace(FID_MENTION_PATTERN, " ");
  for (const match of withoutFidMentions.matchAll(MENTION_PATTERN))
    names.add(match[1].toLowerCase());
  return [...names];
}

function fidFromMention(value: string | undefined): number | null {
  if (!value) return null;
  const fid = Number(value);
  return Number.isSafeInteger(fid) && fid > 0 ? fid : null;
}

/**
 * Strip resolvable @mentions from the text and return their FIDs and byte
 * positions. Usernames that fail to resolve stay in the text unchanged, so a
 * lookup outage degrades to the old plain-text behaviour instead of blocking
 * the post.
 */
export async function encodeCastMentions(
  text: string,
  resolve: MentionResolver,
): Promise<EncodedMentions> {
  const usernames = findMentionUsernames(text);
  FID_MENTION_PATTERN.lastIndex = 0;
  if (!usernames.length && !FID_MENTION_PATTERN.test(text))
    return { text, mentions: [], mentionsPositions: [] };

  const fids = new Map<string, number>();
  await Promise.all(
    usernames.map(async (name) => {
      try {
        const fid = Number(await resolve(name));
        if (Number.isSafeInteger(fid) && fid > 0) fids.set(name, fid);
      } catch {
        // Leave unresolved names as plain text.
      }
    }),
  );

  let out = "";
  let outBytes = 0;
  let cursor = 0;
  const mentions: number[] = [];
  const mentionsPositions: number[] = [];

  for (const match of text.matchAll(ANY_MENTION_PATTERN)) {
    if (mentions.length >= MAX_CAST_MENTIONS) break;
    const fid = match[1]
      ? fidFromMention(match[1])
      : fids.get(match[2].toLowerCase());
    if (!fid) continue;
    const start = match.index!;
    const before = text.slice(cursor, start);
    out += before;
    outBytes += encoder.encode(before).length;
    mentions.push(fid);
    mentionsPositions.push(outBytes);
    cursor = start + match[0].length;
  }
  out += text.slice(cursor);

  return { text: out, mentions, mentionsPositions };
}

export interface ActiveMention {
  query: string;
  start: number;
}

/** Returns the "@query" being typed at the cursor, if any. */
export function activeMentionAt(
  text: string,
  cursor: number,
): ActiveMention | null {
  const before = text.slice(0, cursor);
  const match = /(?:^|[^\w@.])@([a-z0-9][a-z0-9.-]*)?$/i.exec(before);
  if (!match) return null;
  const query = match[1] ?? "";
  return { query, start: cursor - query.length - 1 };
}
