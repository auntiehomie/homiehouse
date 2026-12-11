"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useFarcasterAuth } from "@/lib/farcaster-auth";
import { getPendingDisplayName } from "@/lib/display-name";
import { isPlaceholderName } from "@/lib/placeholder-name";

const DISMISS_KEY = "hh_name_prompt_dismissed";

/** Nudges a signed-in account with no display name to add one. */
export default function AddDisplayNamePrompt() {
  const { fid, displayName } = useFarcasterAuth();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!fid || !isPlaceholderName(displayName, fid)) {
      setShow(false);
      return;
    }
    try {
      setShow(
        !getPendingDisplayName(fid) &&
          sessionStorage.getItem(DISMISS_KEY) !== String(fid),
      );
    } catch {
      setShow(true);
    }
  }, [fid, displayName]);

  if (!show || !fid) return null;

  return (
    <div
      role="note"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        margin: "0 0 12px",
        padding: "12px 14px",
        border: "1px solid var(--accent)",
        borderRadius: 14,
        background: "var(--surface)",
      }}
    >
      <div
        style={{
          flex: 1,
          minWidth: 0,
          fontSize: 14,
          lineHeight: 1.45,
          color: "var(--text-on-dark)",
        }}
      >
        <strong style={{ display: "block" }}>Add a display name</strong>
        <span style={{ color: "var(--muted-on-dark)" }}>
          People see FID {fid} until you do.
        </span>
      </div>
      <Link
        className="btn primary"
        href="/settings?panel=account"
        style={{ whiteSpace: "nowrap" }}
      >
        Add name
      </Link>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => {
          try {
            sessionStorage.setItem(DISMISS_KEY, String(fid));
          } catch {
            /* ignore */
          }
          setShow(false);
        }}
        style={{
          background: "none",
          border: 0,
          color: "var(--muted-on-dark)",
          fontSize: 20,
          padding: 4,
          cursor: "pointer",
        }}
      >
        ×
      </button>
    </div>
  );
}
