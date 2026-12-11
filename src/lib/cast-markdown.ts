/**
 * Helpers for rendering markdown in cast text.
 *
 * Casts are plain text on the network, so other clients show the raw
 * characters. Homiehouse renders a light, safe subset of markdown when a cast
 * clearly uses it, and leaves every other cast on the plain-text path.
 */

/** Markdown syntax worth loading the parser for. */
const MARKDOWN_PATTERNS: RegExp[] = [
  /\*\*[^*\n]+\*\*/, // **bold**
  /(^|[\s(])\*[^*\s][^*\n]*\*(?=$|[\s).,!?:;])/m, // *italic*
  /(^|[\s(])_[^_\s][^_\n]*_(?=$|[\s).,!?:;])/m, // _italic_ (not snake_case)
  /~~[^~\n]+~~/, // ~~strike~~
  /`[^`\n]+`/, // `code`
  /^```/m, // fenced code
  /^#{1,6}\s+\S/m, // # heading
  /^>\s?\S/m, // > quote
  /^\s{0,3}[-*+]\s+\S/m, // - list
  /^\s{0,3}\d{1,3}[.)]\s+\S/m, // 1. list
  /\[[^\]\n]+\]\([^)\s]+\)/, // [link](url)
  /^\s*\|.+\|\s*$/m, // | table |
];

/** True when the text uses markdown that the plain renderer would show raw. */
export function hasCastMarkdown(text: string): boolean {
  if (!text) return false;
  return MARKDOWN_PATTERNS.some((re) => re.test(text));
}

/**
 * Casts rely on single line breaks, which markdown would collapse. Turn each
 * one outside a fenced code block into a hard break (two trailing spaces).
 */
export function preserveCastLineBreaks(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  let inFence = false;
  return lines
    .map((line, i) => {
      if (/^\s*```/.test(line)) {
        inFence = !inFence;
        return line;
      }
      const next = lines[i + 1];
      if (
        inFence ||
        next === undefined ||
        line.trim() === "" ||
        next.trim() === "" ||
        /^\s*```/.test(next)
      ) {
        return line;
      }
      return line.replace(/\s*$/, "  ");
    })
    .join("\n");
}

/** Elements a cast may render. Anything else is unwrapped to its text. */
export const CAST_MARKDOWN_ELEMENTS = [
  "p",
  "br",
  "strong",
  "em",
  "del",
  "code",
  "pre",
  "blockquote",
  "ul",
  "ol",
  "li",
  "a",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "input", // GFM task-list checkboxes (rendered disabled)
  "img", // rendered as a plain link, never loaded inline
];

/** Only http(s) and mailto links survive; everything else is dropped. */
export function safeCastHref(href: string | undefined | null): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (/^(https?:|mailto:)/i.test(trimmed)) return trimmed;
  if (/^\//.test(trimmed) && !/^\/\//.test(trimmed)) return trimmed;
  if (/^([a-z0-9-]+\.)+[a-z]{2,}(\/|$)/i.test(trimmed))
    return `https://${trimmed}`;
  return null;
}
