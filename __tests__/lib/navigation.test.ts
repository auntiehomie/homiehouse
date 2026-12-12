import {
  NAV_SECTIONS,
  QUICK_NAV_ITEMS,
  SETTINGS_ITEM,
  isNavItemActive,
  sectionHasActiveItem,
} from "@/config/navigation";

describe("navigation config", () => {
  it("leads with the Grow section and Learn near the top", () => {
    expect(NAV_SECTIONS[0].id).toBe("grow");
    expect(NAV_SECTIONS[0].items.map((item) => item.href).slice(0, 2)).toEqual([
      "/",
      "/learn",
    ]);
  });

  it("puts Learn first in the mobile bottom bar and keeps the feed", () => {
    expect(QUICK_NAV_ITEMS[0].href).toBe("/learn");
    expect(QUICK_NAV_ITEMS.map((item) => item.href)).toContain("/feed");
  });

  it("keeps money and power-user pages under the collapsible More section", () => {
    const more = NAV_SECTIONS.find((section) => section.id === "more");
    expect(more?.collapsible).toBe(true);
    const moreHrefs = more?.items.map((item) => item.href) ?? [];
    for (const href of ["/shop", "/pro"]) expect(moreHrefs).toContain(href);
    const visible = NAV_SECTIONS.filter(
      (section) => !section.collapsible,
    ).flatMap((section) => section.items.map((item) => item.href));
    for (const href of ["/shop", "/pro"]) expect(visible).not.toContain(href);
  });

  it("lists every destination exactly once", () => {
    const hrefs = [
      ...NAV_SECTIONS.flatMap((section) =>
        section.items.map((item) => item.href),
      ),
      SETTINGS_ITEM.href,
    ];
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("matches active items by exact path or sub-path", () => {
    expect(isNavItemActive("/", { href: "/", exact: true })).toBe(true);
    expect(isNavItemActive("/learn", { href: "/", exact: true })).toBe(false);
    expect(
      isNavItemActive("/learn/library/wallet-basics", { href: "/learn" }),
    ).toBe(true);
    expect(isNavItemActive("/learning", { href: "/learn" })).toBe(false);
    const more = NAV_SECTIONS.find((section) => section.id === "more")!;
    expect(sectionHasActiveItem("/shop", more)).toBe(true);
    expect(sectionHasActiveItem("/feed", more)).toBe(false);
  });
});
