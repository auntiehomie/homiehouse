import type { AppIconName } from "@/components/AppIcon";

/**
 * HomieHouse navigation, shared by the desktop sidebar and the mobile drawer.
 *
 * Learning is the front door (see docs/VISION_LEARNING_HUB.md). Sections follow
 * the three rooms: Grow (learn), Keep (your notes), Share (Hypersnap and
 * people). Wallet sits in Grow because newcomers learn to use one. Power-user
 * and money features live under "More" so they stay out of a newcomer's way.
 */

export type NavIcon = AppIconName | "alerts";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  /** Match only this exact path (not sub-paths) when highlighting. */
  exact?: boolean;
}

export interface NavSection {
  id: "grow" | "keep" | "share" | "more";
  label: string;
  items: NavItem[];
  /** Collapsed by default; opens automatically when one of its items is active. */
  collapsible?: boolean;
}

export const NAV_SECTIONS: NavSection[] = [
  {
    id: "grow",
    label: "Grow",
    items: [
      { href: "/", label: "Home", icon: "home", exact: true },
      { href: "/learn", label: "Learn", icon: "learn" },
      { href: "/ask-homie", label: "Ask Homie", icon: "ask" },
      { href: "/wallet", label: "Wallet", icon: "wallet" },
      { href: "/hh2", label: "HH2 rewards", icon: "token" },
    ],
  },
  {
    id: "keep",
    label: "Keep",
    items: [{ href: "/notes", label: "Notes", icon: "knowledge" }],
  },
  {
    id: "share",
    label: "Share",
    items: [
      { href: "/feed", label: "Feed", icon: "feed" },
      { href: "/compose", label: "Cast", icon: "cast" },
      { href: "/messages", label: "Messages", icon: "messages", exact: true },
      { href: "/channels", label: "Channels", icon: "channels" },
      { href: "/community", label: "Community", icon: "community" },
      { href: "/notifications", label: "Alerts", icon: "alerts" },
    ],
  },
  {
    id: "more",
    label: "More",
    collapsible: true,
    items: [
      { href: "/clips", label: "Clips", icon: "clips" },
      { href: "/castboards", label: "Castboards", icon: "channels" },
      { href: "/apps", label: "Apps", icon: "apps" },
      { href: "/pfp-studio", label: "Studio", icon: "studio" },
      { href: "/shop", label: "Shop", icon: "shop" },
      { href: "/pro", label: "Pro", icon: "pro" },
    ],
  },
];

/** Always visible at the bottom of the nav, outside the sections. */
export const SETTINGS_ITEM: NavItem = {
  href: "/settings",
  label: "Settings",
  icon: "settings",
};

/** Mobile bottom bar: learning first, then the feed, then casting. */
export const QUICK_NAV_ITEMS: NavItem[] = [
  { href: "/learn", label: "Learn", icon: "learn" },
  { href: "/feed", label: "Feed", icon: "feed", exact: true },
  { href: "/compose", label: "Cast", icon: "cast" },
];

export function isNavItemActive(
  pathname: string,
  item: Pick<NavItem, "href" | "exact">,
): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(item.href + "/");
}

export function sectionHasActiveItem(
  pathname: string,
  section: NavSection,
): boolean {
  return section.items.some((item) => isNavItemActive(pathname, item));
}
