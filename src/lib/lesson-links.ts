/**
 * Finds web addresses in lesson text (full URLs and bare domains such as
 * "arxiv.org/abs/1602.05629") so lesson cards can render them as links.
 *
 * Lesson text is mostly AI-written and cached, so known retired addresses are
 * also mapped to their current pages here, at render time, which fixes lessons
 * that were generated before the address moved.
 */

export type LessonTextPart =
  { type: "text"; text: string } | { type: "link"; text: string; href: string };

// Common TLDs only, so ordinary words with a dot (e.g. "Node.js", "README.md")
// are left alone.
const TLDS = [
  "com",
  "org",
  "net",
  "io",
  "xyz",
  "app",
  "dev",
  "co",
  "ai",
  "gov",
  "edu",
  "info",
  "me",
  "tech",
  "so",
  "fi",
  "finance",
  "network",
  "exchange",
  "gg",
  "fyi",
  "lol",
  "wtf",
  "us",
  "uk",
  "ca",
  "eu",
  "de",
  "page",
  "site",
  "sh",
  "to",
  "tv",
  "link",
  "money",
  "cash",
  "art",
  "id",
  "cc",
  "pro",
  "social",
  "foundation",
  "community",
  "world",
  "one",
  "zone",
].join("|");

const LINK_RE = new RegExp(
  `https?:\\/\\/[^\\s<>"]+|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+(?:${TLDS})(?![a-z0-9-])(?:[/?#][^\\s<>"]*)?`,
  "gi",
);

const TRAILING_PUNCTUATION = /[.,;:!?'"’”*_]+$/;

/** Drop sentence punctuation and unbalanced closing brackets from a match. */
function trimMatch(raw: string): string {
  let text = raw;
  for (;;) {
    const before = text;
    text = text.replace(TRAILING_PUNCTUATION, "");
    for (const [open, close] of [
      ["(", ")"],
      ["[", "]"],
    ] as const) {
      if (
        text.endsWith(close) &&
        text.split(close).length > text.split(open).length
      )
        text = text.slice(0, -1);
    }
    if (text === before) return text;
  }
}

/**
 * Retired addresses that still show up in older AI-written lessons, mapped to
 * the page that replaced them. Each target was checked on Dec 26, 2026.
 */
function currentAddress(url: URL): URL {
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const path = url.pathname;
  // The Playground moved from its own subdomain to the platform dashboard.
  if (
    host === "playground.openai.com" ||
    (host === "beta.openai.com" && path.startsWith("/playground"))
  )
    return new URL("https://platform.openai.com/playground");
  // API docs left openai.com/docs and beta.openai.com/docs for
  // developers.openai.com/api/docs with the same guide paths.
  if (
    (host === "openai.com" || host === "beta.openai.com") &&
    (path === "/docs" || path.startsWith("/docs/"))
  )
    return new URL(
      `https://developers.openai.com/api${path}${url.search}${url.hash}`,
    );
  return url;
}

/** Shows an address the way lessons write it: no scheme, no trailing slash. */
function displayAddress(url: URL): string {
  const text = `${url.host}${url.pathname}${url.search}${url.hash}`;
  return text.replace(/\/$/, "");
}

/** https URL for an address found in lesson text, or null if it isn't one. */
export function lessonLinkHref(address: string): string | null {
  const withScheme = /^https?:\/\//i.test(address)
    ? address.replace(/^http:\/\//i, "https://")
    : `https://${address}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (!url.hostname.includes(".")) return null;
    return currentAddress(url).toString();
  } catch {
    return null;
  }
}

/** Splits lesson text into plain text and link parts. */
export function splitLessonLinks(text: string): LessonTextPart[] {
  const source = typeof text === "string" ? text : "";
  const parts: LessonTextPart[] = [];
  let last = 0;
  for (const match of source.matchAll(LINK_RE)) {
    const start = match.index ?? 0;
    // Skip email addresses, @handles and fragments of longer tokens.
    const prev = start > 0 ? source[start - 1] : "";
    if (prev && /[@\w./\-]/.test(prev)) continue;
    const raw = trimMatch(match[0]);
    if (!raw) continue;
    const href = lessonLinkHref(raw);
    if (!href) continue;
    if (start > last)
      parts.push({ type: "text", text: source.slice(last, start) });
    const hasScheme = /^https?:\/\//i.test(raw);
    const asWritten = new URL(
      hasScheme ? raw.replace(/^http:/i, "https:") : `https://${raw}`,
    ).toString();
    // When the address was swapped for its current page, show the new one so
    // the text and the link agree.
    const shown =
      href === asWritten
        ? raw
        : hasScheme
          ? href
          : displayAddress(new URL(href));
    parts.push({ type: "link", text: shown, href });
    last = start + raw.length;
  }
  if (last < source.length)
    parts.push({ type: "text", text: source.slice(last) });
  return parts;
}
