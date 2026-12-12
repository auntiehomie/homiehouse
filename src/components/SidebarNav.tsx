"use client";

import Link from "next/link";
import GettingStartedButton from "./GettingStartedButton";
import HHLogo from "./HHLogo";
import { ChannelSidebar } from "./ChannelStrip";
import NavSections from "./NavSections";
import ProfileSummary from "./ProfileSummary";
import SignOutButton from "./SignOutButton";

export default function SidebarNav({
  showBrand = true,
}: {
  showBrand?: boolean;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
      {showBrand && (
        <Link
          href="/"
          aria-label="HomieHouse home"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "6px 12px 4px",
            textDecoration: "none",
            color: "var(--text-on-dark)",
          }}
        >
          <HHLogo size={26} />
          <span
            style={{ fontSize: 16, fontWeight: 700, letterSpacing: "-0.02em" }}
          >
            HomieHouse
          </span>
        </Link>
      )}
      <NavSections />

      <GettingStartedButton />
      <ProfileSummary />

      {/* Divider */}
      <div
        style={{ height: 1, background: "var(--border)", marginBottom: 16 }}
      />

      {/* Channels */}
      <ChannelSidebar />

      <SignOutButton />
    </div>
  );
}
