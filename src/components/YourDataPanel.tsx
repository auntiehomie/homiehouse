"use client";

import Link from "next/link";
import { useState } from "react";
import { ensureAuthHeaders, getAuthHeaders } from "@/lib/client-auth";
import { DELETE_CONFIRMATION } from "@/lib/user-data";

/** HomieHouse keys this device keeps for the signed-in person. Cleared after a full delete. */
const LOCAL_PREFIXES = ["hh_", "homiehouse"];

function clearThisDevice() {
  try {
    for (const store of [localStorage, sessionStorage]) {
      Object.keys(store)
        .filter((key) => LOCAL_PREFIXES.some((prefix) => key.startsWith(prefix)))
        .forEach((key) => store.removeItem(key));
    }
  } catch {
    /* private mode */
  }
}

/**
 * Settings → Your data: download everything HomieHouse stores about you, or
 * erase it. Explains that casts and profile live on the network, not here.
 */
export default function YourDataPanel({ signedIn, onDeleted }: { signedIn: boolean; onDeleted?: () => void }) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");

  async function download() {
    setBusy(true);
    setStatus(null);
    try {
      const headers = getAuthHeaders() ?? (await ensureAuthHeaders("read:all"));
      if (!headers) throw new Error("Sign in to download your data.");
      const res = await fetch("/api/my-data", { headers: { ...headers } });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Download failed. Try again.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "homiehouse-data.json";
      a.click();
      URL.revokeObjectURL(url);
      setStatus("Downloaded. Your notes on this device are under Learning → Export Notes.");
    } catch (err) {
      setStatus((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function erase() {
    setBusy(true);
    setStatus(null);
    try {
      const headers = await ensureAuthHeaders("write:profile");
      if (!headers) throw new Error("Sign in again to confirm it's you, then retry.");
      const res = await fetch("/api/my-data", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ confirm: typed }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 207) {
        setStatus(`Most of your data was deleted, but ${body.failed?.length ?? "some"} part(s) failed. Try again in a few minutes.`);
        return;
      }
      if (!res.ok) throw new Error(body.error || "Delete failed. Try again.");
      clearThisDevice();
      setConfirming(false);
      setTyped("");
      onDeleted?.();
      setStatus("Deleted. You're signed out everywhere, and @thehomie won't remember you. HH2 balances and receipts are kept so nothing you earned or paid for is lost.");
    } catch (err) {
      setStatus((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const button = "min-h-11 rounded-xl border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text-on-dark)] disabled:opacity-50";

  return (
    <div className="flex flex-col gap-3 p-4 text-sm text-[var(--muted-on-dark)]">
      <p className="m-0 leading-6">
        Your casts, follows, and profile live on the Hypersnap network under your own keys, so they go
        wherever you go. HomieHouse only keeps app data like saved casts, learning progress, and settings.{" "}
        <Link href="/data" className="text-[var(--accent)]">How your data works</Link>
      </p>
      {!signedIn ? (
        <p className="m-0">Sign in to download or delete your HomieHouse data.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={busy} onClick={download}>
              Download my data
            </button>
            <button
              type="button"
              className={`${button} border-[#ef4444] text-[#ef4444]`}
              disabled={busy}
              onClick={() => setConfirming((open) => !open)}
            >
              Delete my HomieHouse data
            </button>
          </div>
          {confirming && (
            <div className="rounded-xl border border-[#ef4444] p-3">
              <p className="m-0 leading-6 text-[var(--text-on-dark)]">
                This erases saved casts, notes, scheduled casts, learning progress, settings, and what
                @thehomie remembers, and signs you out everywhere. It can&apos;t be undone. Your casts on the
                network are not affected. HH2 balances and payment records are kept.
              </p>
              <label className="mt-3 block">
                Type <strong className="text-[var(--text-on-dark)]">{DELETE_CONFIRMATION}</strong> to confirm
                <input
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  autoComplete="off"
                  className="mt-2 block min-h-11 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 text-[var(--text-on-dark)]"
                />
              </label>
              <button
                type="button"
                className="mt-3 min-h-11 rounded-xl bg-[#ef4444] px-4 font-semibold text-white disabled:opacity-50"
                disabled={busy || typed.trim().toLowerCase() !== DELETE_CONFIRMATION}
                onClick={erase}
              >
                Permanently delete
              </button>
            </div>
          )}
        </>
      )}
      {status && <p role="status" className="m-0 text-[var(--text-on-dark)]">{status}</p>}
    </div>
  );
}
