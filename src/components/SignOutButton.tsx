"use client";

import { useFarcasterAuth } from "@/lib/farcaster-auth";

/** Sign-out row for the bottom of the menu and sidebar. Hidden when signed out. */
export default function SignOutButton({
  onSignedOut,
}: {
  onSignedOut?: () => void;
}) {
  const { fid, signOut } = useFarcasterAuth();
  if (!fid) return null;
  return (
    <div
      style={{
        borderTop: "1px solid var(--border)",
        marginTop: 16,
        paddingTop: 12,
      }}
    >
      <button
        type="button"
        onClick={() => {
          signOut();
          onSignedOut?.();
        }}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "11px 12px",
          borderRadius: 10,
          border: 0,
          background: "transparent",
          color: "#ef4444",
          fontSize: 15,
          fontWeight: 500,
          textAlign: "left",
          cursor: "pointer",
        }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9"
          />
        </svg>
        Sign out
      </button>
    </div>
  );
}
