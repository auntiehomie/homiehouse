"use client";

import GettingStartedButton from "./GettingStartedButton";
import { ChannelSidebar } from "./ChannelStrip";
import NavSections from "./NavSections";
import ProfileSummary from "./ProfileSummary";
import SignOutButton from "./SignOutButton";

export default function SidebarNav() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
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
