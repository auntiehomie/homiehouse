"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import AppIcon from "./AppIcon";
import NotificationBadge from "./NotificationBadge";
import {
  NAV_SECTIONS,
  SETTINGS_ITEM,
  isNavItemActive,
  sectionHasActiveItem,
  type NavItem,
} from "@/config/navigation";

interface NavSectionsProps {
  /** Vertical padding of each link; the drawer uses larger touch targets. */
  itemPadding?: string;
  /** Rewrites an item's href/label (the drawer turns Cast into Mention on profiles). */
  transformItem?: (item: NavItem) => { href: string; label: string };
  onNavigate?: () => void;
}

function NavIconFor({ item }: { item: NavItem }) {
  if (item.icon === "alerts") return <NotificationBadge className="w-5 h-5" />;
  return <AppIcon name={item.icon} className="w-5 h-5" />;
}

const sectionLabelStyle: React.CSSProperties = {
  margin: "14px 12px 6px",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "var(--muted-on-dark)",
  opacity: 0.75,
};

export default function NavSections({
  itemPadding = "9px 12px",
  transformItem,
  onNavigate,
}: NavSectionsProps) {
  const pathname = usePathname();
  const moreSection = NAV_SECTIONS.find((section) => section.collapsible);
  const moreHasActive = moreSection
    ? sectionHasActiveItem(pathname, moreSection)
    : false;
  const [moreOpen, setMoreOpen] = useState(moreHasActive);

  // Open "More" when the user lands on one of its pages.
  useEffect(() => {
    if (moreHasActive) setMoreOpen(true);
  }, [moreHasActive]);

  const renderItem = (item: NavItem) => {
    const active = isNavItemActive(pathname, item);
    const { href, label } = transformItem ? transformItem(item) : item;
    return (
      <Link
        key={item.href}
        data-feed-navigation={item.href === "/feed" ? "true" : undefined}
        href={href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        scroll={
          item.href === "/feed" && pathname.startsWith("/cast/")
            ? false
            : undefined
        }
        className="hh-nav-link"
        data-active={active ? "true" : undefined}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: itemPadding,
          borderRadius: 10,
          textDecoration: "none",
          fontWeight: active ? 600 : 400,
          fontSize: 15,
          color: active ? "var(--accent)" : "var(--muted-on-dark)",
          background: active ? "var(--accent-soft)" : undefined,
        }}
      >
        <span style={{ flexShrink: 0, display: "flex", alignItems: "center" }}>
          <NavIconFor item={item} />
        </span>
        <span>{label}</span>
      </Link>
    );
  };

  return (
    <nav
      aria-label="Main"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
        marginBottom: 20,
      }}
    >
      <style>{`
        .hh-nav-link { transition: background 0.18s ease, color 0.18s ease, transform 0.18s ease; }
        .hh-nav-link:not([data-active]):hover { background: var(--surface-subtle); }
        .hh-nav-link:active { transform: scale(0.98); }
        .hh-nav-more-panel {
          display: grid;
          grid-template-rows: 0fr;
          transition: grid-template-rows 0.24s ease;
        }
        .hh-nav-more-panel[data-open="true"] { grid-template-rows: 1fr; }
        .hh-nav-more-chevron { transition: transform 0.24s ease; }
        .hh-nav-more-chevron[data-open="true"] { transform: rotate(90deg); }
        @media (prefers-reduced-motion: reduce) {
          .hh-nav-link, .hh-nav-more-panel, .hh-nav-more-chevron { transition: none; }
        }
      `}</style>

      {NAV_SECTIONS.map((section) => {
        if (section.collapsible) {
          const panelId = `hh-nav-${section.id}`;
          return (
            <div key={section.id}>
              <button
                type="button"
                onClick={() => setMoreOpen((open) => !open)}
                aria-expanded={moreOpen}
                aria-controls={panelId}
                className="hh-nav-link"
                style={{
                  ...sectionLabelStyle,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  width: "calc(100% - 12px)",
                  padding: "4px 0",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                <svg
                  className="hh-nav-more-chevron"
                  data-open={moreOpen ? "true" : "false"}
                  width="10"
                  height="10"
                  viewBox="0 0 10 10"
                  aria-hidden="true"
                >
                  <path
                    d="M3 1.5 6.5 5 3 8.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                {section.label}
              </button>
              <div
                id={panelId}
                className="hh-nav-more-panel"
                data-open={moreOpen ? "true" : "false"}
              >
                <div
                  style={{
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                  }}
                  inert={!moreOpen}
                >
                  {section.items.map(renderItem)}
                </div>
              </div>
            </div>
          );
        }
        return (
          <div
            key={section.id}
            role="group"
            aria-label={section.label}
            style={{ display: "flex", flexDirection: "column", gap: 2 }}
          >
            <p style={sectionLabelStyle}>{section.label}</p>
            {section.items.map(renderItem)}
          </div>
        );
      })}

      <div style={{ height: 8 }} />
      {renderItem(SETTINGS_ITEM)}
    </nav>
  );
}
