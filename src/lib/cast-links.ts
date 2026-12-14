// Recognise links to a single cast so HomieHouse can show the cast itself
// (read from Hypersnap) instead of loading another client's website.
//
// Supported forms:
//   farcaster.xyz/~/c/[network:]0xhash        → no username
//   farcaster.xyz/username/0xhash             → username captured
//   warpcast.com/username/0xhash              → username captured
//   warpcast.com/~/conversations/0xhash       → no username
//   quilcast.com/c/[0x]<40-hex hash>          → no username (Hypersnap client)
//
// farcaster.xyz hashes may be a short prefix (~8 hex chars). Quilcast links
// carry the full 20-byte cast hash.

export interface ParsedCastUrl {
  hash: string;
  username: string | null;
}

const QUILCAST_HOSTS = new Set(['quilcast.com', 'www.quilcast.com']);

/**
 * Quilcast is a Hypersnap web client. Its cast pages (/c/<hash>) are a
 * JavaScript app shell that advertises fc:miniapp tags, so the generic embed
 * path used to open the whole Quilcast site inside the Mini App sheet, which
 * rendered blank. The cast lives on Hypersnap, so read it natively instead.
 */
function parseQuilcastCastUrl(url: string): ParsedCastUrl | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (!QUILCAST_HOSTS.has(parsed.hostname.toLowerCase())) return null;
  const match = parsed.pathname.match(/^\/c\/((?:0x)?[a-fA-F0-9]{40})\/?$/);
  return match ? { hash: match[1], username: null } : null;
}

export function parseFarcasterCastUrl(url: string): ParsedCastUrl | null {
  const quilcast = parseQuilcastCastUrl(url);
  if (quilcast) return quilcast;

  // The 0x prefix is optional: external Warpcast/farcaster.xyz links carry it,
  // but this app builds quote-cast URLs from the raw node hash (no 0x). Require
  // >=6 hex chars so a plain path segment isn't mistaken for a hash.
  const HASH = '((?:0x)?[a-fA-F0-9]{6,})';

  // ~/c and ~/conversations forms — no username in the path
  const canonical = url.match(
    new RegExp(`(?:www\\.)?(?:farcaster\\.xyz/~/c|warpcast\\.com/~/conversations)/(?:[a-z]+:)?${HASH}`, 'i')
  );
  if (canonical) return { hash: canonical[1], username: null };

  // username/hash form
  const withUser = url.match(
    new RegExp(`(?:www\\.)?(?:farcaster\\.xyz|warpcast\\.com)/([^/~][^/]*)/${HASH}`, 'i')
  );
  if (withUser) return { hash: withUser[2], username: withUser[1] };

  return null;
}

/** Find every cast URL inside a block of cast text. */
export function findFarcasterCastUrls(
  text: string
): Array<{ url: string; hash: string; username: string | null }> {
  if (!text) return [];
  const urls = text.match(/https?:\/\/[^\s]+/gi) ?? [];
  const out: Array<{ url: string; hash: string; username: string | null }> = [];
  const seen = new Set<string>();
  for (const raw of urls) {
    const url = raw.replace(/[),.]+$/, ''); // trim trailing punctuation
    const parsed = parseFarcasterCastUrl(url);
    if (parsed && !seen.has(parsed.hash.toLowerCase())) {
      seen.add(parsed.hash.toLowerCase());
      out.push({ url, ...parsed });
    }
  }
  return out;
}
