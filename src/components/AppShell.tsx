"use client";

import DesktopRail from "./DesktopRail";
import SidebarNav from "./SidebarNav";

interface AppShellProps {
  children: React.ReactNode;
  /** Show the right-hand "what's next" panel on wide screens. */
  rail?: boolean;
}

/**
 * Desktop: a centered three-column layout (menu · content · optional panel),
 * capped so wide monitors don't leave a gap between the menu and the content.
 * Below lg the menu moves to the mobile bottom bar and drawer.
 */
export default function AppShell({ children, rail = false }: AppShellProps) {
  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--background)",
        color: "var(--foreground)",
        paddingBottom: 80,
        overflowX: "hidden",
        maxWidth: "100%",
      }}
    >
      <div className="hh-shell px-3 sm:px-6">
        <div className="flex gap-6 xl:gap-8 items-start">
          {/* Desktop sidebar — hidden below lg */}
          <aside
            className="hidden lg:block shrink-0 hh-desktop-sidebar"
            style={{
              width: 232,
              position: "sticky",
              top: 16,
              maxHeight: "calc(100vh - 32px)",
              overflowY: "auto",
              scrollbarWidth: "none",
            }}
          >
            <SidebarNav />
          </aside>

          {/* Main content */}
          <div
            className="flex-1 min-w-0 hh-shell-main"
            style={{ minWidth: 0, maxWidth: "100%" }}
          >
            {children}
          </div>

          {rail && <DesktopRail />}
        </div>
      </div>
    </div>
  );
}
