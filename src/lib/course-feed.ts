import { CURATED_MODULES, NEW_COURSE_IDS } from "@/lib/curated-curriculum";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://homiehouse.app";

export type FeedItem = {
  title: string;
  description: string;
  path: string;
  date?: string;
  categories?: string[];
};

const posts: FeedItem[] = [
  {
    title: "Welcome to HomieHouse",
    description:
      "A cozy home for learning Web3, sharing ideas, and making sense of the decentralized web.",
    path: "/now",
    date: "2026-09-09",
  },
];

const escapeXml = (value: string) =>
  value.replace(
    /[<>&'"]/g,
    (char) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        "'": "&apos;",
        '"': "&quot;",
      })[char] || char,
  );

/**
 * Every free course, so feed readers and RSS bots pick up the catalog.
 * Courses marked new come first; the rest follow with the most recently added
 * curriculum first. Courses carry no publish date, so none is invented.
 */
export function courseFeedItems(): FeedItem[] {
  const newest = CURATED_MODULES.filter((module) =>
    NEW_COURSE_IDS.has(module.id),
  );
  const rest = CURATED_MODULES.filter(
    (module) => !NEW_COURSE_IDS.has(module.id),
  ).reverse();
  return [...newest, ...rest].map((module) => ({
    title: module.title,
    description: `${module.description} (${module.estimatedMinutes} min, ${module.difficulty})`,
    path: `/learn/library/${module.id}`,
    categories: module.tags,
  }));
}

export function buildFeed(baseUrl = BASE_URL): string {
  const items = [...courseFeedItems(), ...posts]
    .map((item) => {
      const link = `${baseUrl}${item.path}`;
      const pubDate = item.date
        ? `\n      <pubDate>${new Date(`${item.date}T00:00:00Z`).toUTCString()}</pubDate>`
        : "";
      const categories = (item.categories ?? [])
        .map(
          (category) => `\n      <category>${escapeXml(category)}</category>`,
        )
        .join("");
      return `\n    <item>\n      <title>${escapeXml(item.title)}</title>\n      <link>${escapeXml(link)}</link>\n      <guid isPermaLink="true">${escapeXml(link)}</guid>\n      <description>${escapeXml(item.description)}</description>${pubDate}${categories}\n    </item>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>HomieHouse courses</title><link>${escapeXml(baseUrl)}/learn/library</link><atom:link href="${escapeXml(baseUrl)}/rss.xml" rel="self" type="application/rss+xml"/><description>Free, sourced courses on AI, crypto safety, DeFi, creators and the open social web, from HomieHouse.</description><language>en-us</language>${items}\n  </channel></rss>`;
}
