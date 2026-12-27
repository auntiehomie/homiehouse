import { buildFeed, courseFeedItems } from "@/lib/course-feed";
import { CURATED_MODULES, NEW_COURSE_IDS } from "@/lib/curated-curriculum";

describe("course feed", () => {
  it("lists every free course once, new courses first", () => {
    const items = courseFeedItems();
    expect(items).toHaveLength(CURATED_MODULES.length);
    expect(new Set(items.map((item) => item.path)).size).toBe(
      CURATED_MODULES.length,
    );
    const firstOld = items.findIndex(
      (item) => !NEW_COURSE_IDS.has(item.path.split("/").pop()!),
    );
    const lastNew = items
      .map((item) => NEW_COURSE_IDS.has(item.path.split("/").pop()!))
      .lastIndexOf(true);
    if (lastNew >= 0 && firstOld >= 0) expect(lastNew).toBeLessThan(firstOld);
  });

  it("builds valid-looking RSS with course links on the given site", () => {
    const xml = buildFeed("https://homiehouse.app");
    expect(xml.startsWith("<?xml")).toBe(true);
    expect(xml).toContain(
      '<atom:link href="https://homiehouse.app/rss.xml" rel="self"',
    );
    expect(xml).toContain(
      `<link>https://homiehouse.app/learn/library/${CURATED_MODULES[0].id}</link>`,
    );
    expect(xml).toContain("<link>https://homiehouse.app/now</link>");
    expect(xml).not.toContain("homiehouse.lol");
    expect((xml.match(/<item>/g) || []).length).toBe(
      CURATED_MODULES.length + 1,
    );
  });
});
