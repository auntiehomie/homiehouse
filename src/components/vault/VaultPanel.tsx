"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  type PendingVault,
  addPasskeyToVault,
  commitVault,
  createPasskeyWrapper,
  prepareVault,
  recoveryKitText,
  unlockWithPasskey,
  unlockWithRecoveryCode,
  vaultHasPasskey,
} from "@/lib/vault/client";
import { VaultUnlockError } from "@/lib/vault/crypto";
import {
  PasskeyPrfUnsupportedError,
  passkeysSupported,
} from "@/lib/vault/passkey";
import type { NotesVault } from "./useNotesVault";
import {
  type SetupStep,
  clearSetupProgress,
  preparePendingOnce,
  readSetupProgress,
  restoreSetupProgress,
  setupInProgress,
  writeSetupProgress,
} from "./setupProgress";

interface VaultPanelProps {
  fid: number | null | undefined;
  username?: string | null;
  vault: NotesVault;
  /** Notes saved only on this device, which move into the vault. */
  localNoteCount: number;
}

const STYLES = `
  .hh-vault-card {
    border-radius: 16px;
    border: 1px solid var(--border);
    background: var(--surface);
    padding: 18px 18px 16px;
    margin-bottom: 16px;
    animation: hh-vault-in .32s cubic-bezier(.2,.8,.2,1);
  }
  .hh-vault-card h2 { margin: 0 0 6px; font-size: 17px; color: var(--text-on-dark); }
  .hh-vault-card p { margin: 0; font-size: 14px; line-height: 1.6; color: var(--muted-on-dark); }
  .hh-vault-points { display: grid; gap: 10px; margin: 14px 0 16px; padding: 0; list-style: none; }
  .hh-vault-points li { display: flex; gap: 10px; font-size: 14px; line-height: 1.5; color: var(--text-on-dark); }
  .hh-vault-points li span:first-child { flex-shrink: 0; }
  .hh-vault-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .hh-vault-btn {
    min-height: 42px; padding: 10px 16px; border-radius: 11px; font-size: 14px; font-weight: 650;
    border: 1px solid var(--border); background: transparent; color: var(--text-on-dark); cursor: pointer;
    transition: transform .16s ease, opacity .16s ease, background .16s ease;
  }
  .hh-vault-btn:hover { background: var(--surface-subtle); }
  .hh-vault-btn:active { transform: scale(.97); }
  .hh-vault-btn[disabled] { opacity: .5; cursor: default; transform: none; }
  .hh-vault-btn.primary { background: var(--btn-primary-bg); color: var(--btn-primary-color); border-color: transparent; }
  .hh-vault-btn.primary:hover { opacity: .9; }
  .hh-vault-btn.danger { color: #f87171; border-color: rgba(248,113,113,.4); }
  .hh-vault-link { background: none; border: none; padding: 4px 0; font-size: 13px; color: var(--muted-on-dark); text-decoration: underline; cursor: pointer; }
  .hh-vault-input {
    width: 100%; min-height: 44px; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--border);
    background: var(--bg-dark); color: var(--text-on-dark); font-size: 15px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: .04em;
  }
  .hh-vault-error { margin-top: 10px; font-size: 13px; color: #f87171; }
  .hh-vault-status {
    display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    padding: 10px 14px; margin-bottom: 16px; border-radius: 12px; border: 1px solid rgba(52,211,153,.25);
    background: rgba(52,211,153,.06); font-size: 13px; color: var(--text-on-dark);
    animation: hh-vault-in .32s cubic-bezier(.2,.8,.2,1);
  }
  .hh-vault-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; margin-right: 6px; transition: background .2s ease; }
  .hh-vault-overlay {
    position: fixed; inset: 0; z-index: 10000; background: rgba(0,0,0,.6); display: flex;
    align-items: center; justify-content: center; padding: 16px; animation: hh-vault-fade .2s ease;
  }
  .hh-vault-sheet {
    width: 100%; max-width: 480px; max-height: calc(100dvh - 32px); overflow-y: auto;
    border-radius: 20px; background: var(--bg-dark); border: 1px solid var(--border); padding: 22px;
    animation: hh-vault-up .32s cubic-bezier(.2,.8,.2,1);
  }
  .hh-vault-step { animation: hh-vault-in .28s cubic-bezier(.2,.8,.2,1); }
  .hh-vault-progress { display: flex; gap: 6px; margin-bottom: 18px; }
  .hh-vault-progress span { height: 4px; flex: 1; border-radius: 99px; background: var(--border); transition: background .3s ease; }
  .hh-vault-progress span[data-on="true"] { background: var(--accent); }
  .hh-vault-code {
    margin: 14px 0; padding: 16px; border-radius: 14px; background: var(--surface); border: 1px dashed var(--border);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 17px; line-height: 1.7;
    letter-spacing: .06em; color: var(--text-on-dark); text-align: center; word-spacing: .2em; user-select: all;
  }
  @keyframes hh-vault-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  @keyframes hh-vault-up { from { opacity: 0; transform: translateY(24px) scale(.98); } to { opacity: 1; transform: none; } }
  @keyframes hh-vault-fade { from { opacity: 0; } to { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) {
    .hh-vault-card, .hh-vault-status, .hh-vault-overlay, .hh-vault-sheet, .hh-vault-step { animation: none; }
    .hh-vault-btn, .hh-vault-progress span { transition: none; }
  }
`;

function errorText(error: unknown): string {
  if (
    error instanceof VaultUnlockError ||
    error instanceof PasskeyPrfUnsupportedError
  )
    return error.message;
  if (error instanceof DOMException && error.name === "NotAllowedError")
    return "The passkey request was cancelled or timed out.";
  if (error instanceof DOMException && error.name === "InvalidStateError")
    return "This device already has a passkey for your vault.";
  return error instanceof Error ? error.message : "Something went wrong.";
}

const KIT_FILENAME = "homiehouse-vault-recovery-kit.txt";

/**
 * True on an iPhone or iPad, or when HomieHouse runs as an app added to the
 * Home Screen. There a download leaves the app for a file viewer, and coming
 * back can reload the page, so the kit is saved through the share sheet.
 */
function preferShareSheet(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const standalone =
    nav.standalone === true ||
    window.matchMedia?.("(display-mode: standalone)").matches === true;
  const ios =
    /iPad|iPhone|iPod/.test(nav.userAgent) ||
    (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
  return standalone || ios;
}

function downloadKitFile(text: string) {
  const blob = new Blob([text], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  // Some browsers ignore clicks on a link that isn't in the page, or open it
  // as a page instead of saving it, so add it, click it and take it away.
  const a = document.createElement("a");
  a.href = url;
  a.download = KIT_FILENAME;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Leave the file available while the save dialog is open.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function saveKit(code: string, username?: string | null) {
  const text = recoveryKitText(code, username);
  if (preferShareSheet() && typeof File !== "undefined") {
    const file = new File([text], KIT_FILENAME, { type: "text/plain" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        // The share sheet offers Save to Files, Notes and password managers
        // without leaving the app.
        await navigator.share({
          files: [file],
          title: "HomieHouse vault recovery kit",
        });
        return;
      } catch (e) {
        // Closing the share sheet is not an error.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
  }
  downloadKitFile(text);
}

function printKit(code: string, username?: string | null) {
  const win = window.open("", "_blank", "width=600,height=700");
  if (!win) return;
  const pre = win.document.createElement("pre");
  pre.textContent = recoveryKitText(code, username);
  pre.style.cssText =
    "font: 15px/1.6 ui-monospace, Menlo, monospace; white-space: pre-wrap; padding: 24px;";
  win.document.title = "HomieHouse vault recovery kit";
  win.document.body.appendChild(pre);
  win.focus();
  win.print();
}

// ─── Setup flow ──────────────────────────────────────────────────────────────

function SetupSheet({
  fid,
  username,
  localNoteCount,
  onClose,
  onDone,
}: {
  fid: number;
  username?: string | null;
  localNoteCount: number;
  onClose: () => void;
  onDone: (key: CryptoKey) => Promise<void>;
}) {
  // Start from any progress this tab already has, so the sheet keeps its step
  // and the same recovery code if it is mounted again.
  const [initial] = useState(() => readSetupProgress(fid));
  const [step, setStep] = useState<SetupStep>(initial.step);
  const [pending, setPending] = useState<PendingVault | null>(initial.pending);
  const [saved, setSaved] = useState(initial.saved);
  const [confirm, setConfirm] = useState(initial.confirm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passkeyNote, setPasskeyNote] = useState<string | null>(null);
  const canPasskey = passkeysSupported();

  useEffect(() => {
    let active = true;
    preparePendingOnce(fid, prepareVault)
      .then((p) => {
        if (!active) return;
        // A setup kept from before a reload comes back at the step it was on.
        const kept = readSetupProgress(fid);
        if (kept.pending === p && kept.step !== "why") {
          setStep(kept.step);
          setSaved(kept.saved);
          setConfirm(kept.confirm);
        }
        setPending(p);
      })
      .catch((e) => active && setError(errorText(e)));
    return () => {
      active = false;
    };
  }, [fid]);

  useEffect(() => {
    writeSetupProgress(fid, { pending, step, saved, confirm });
  }, [fid, pending, step, saved, confirm]);

  function close() {
    void clearSetupProgress(fid);
    onClose();
  }

  const lastGroup = pending?.recoveryCode.split("-").pop() ?? "";
  const confirmed = confirm.trim().toUpperCase() === lastGroup;

  async function finish(vault: PendingVault) {
    setStep("saving");
    setError(null);
    try {
      const key = await commitVault(fid, vault);
      await onDone(key);
      setStep("done");
    } catch (e) {
      setError(errorText(e));
      setStep(canPasskey ? "passkey" : "code");
    }
  }

  async function addPasskey() {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      const wrapper = await createPasskeyWrapper(
        fid,
        pending.raw,
        username ? `@${username}` : `FID ${fid}`,
      );
      const next = { ...pending, wrappers: [...pending.wrappers, wrapper] };
      setPending(next);
      await finish(next);
    } catch (e) {
      if (e instanceof PasskeyPrfUnsupportedError) {
        setPasskeyNote(
          "This device’s passkeys can’t unlock an encrypted vault yet. Your recovery code will do the job.",
        );
      } else {
        setError(errorText(e));
      }
    } finally {
      setBusy(false);
    }
  }

  const steps: SetupStep[] = canPasskey
    ? ["why", "code", "passkey", "done"]
    : ["why", "code", "done"];
  const stepIndex = steps.indexOf(step === "saving" ? "done" : step);

  return (
    <div
      className="hh-vault-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hh-vault-title"
    >
      <div className="hh-vault-sheet">
        <div className="hh-vault-progress" aria-hidden="true">
          {steps.map((s, i) => (
            <span key={s} data-on={i <= stepIndex ? "true" : "false"} />
          ))}
        </div>

        {step === "why" && (
          <div className="hh-vault-step">
            <h2
              id="hh-vault-title"
              style={{
                margin: "0 0 8px",
                fontSize: 21,
                color: "var(--text-on-dark)",
              }}
            >
              You hold the keys
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: 15,
                lineHeight: 1.65,
                color: "var(--muted-on-dark)",
              }}
            >
              Your notes will be locked on your device before they are saved.
              HomieHouse stores only the locked copy, so nobody else can read
              it, including us.
            </p>
            <ul className="hh-vault-points">
              <li>
                <span>🔑</span>
                <span>
                  That also means we can’t reset it for you. Your recovery code
                  is the spare key.
                </span>
              </li>
              <li>
                <span>📄</span>
                <span>
                  Next you’ll save a recovery kit. This is the same habit that
                  keeps wallets and accounts safe.
                </span>
              </li>
              {canPasskey && (
                <li>
                  <span>👆</span>
                  <span>
                    Then you can add a passkey to unlock with Face ID, a
                    fingerprint or your device PIN.
                  </span>
                </li>
              )}
            </ul>
            <div className="hh-vault-row">
              <button
                className="hh-vault-btn primary"
                disabled={!pending}
                onClick={() => setStep("code")}
              >
                {pending ? "Make my recovery kit" : "Preparing…"}
              </button>
              <button className="hh-vault-btn" onClick={close}>
                Not now
              </button>
            </div>
          </div>
        )}

        {step === "code" && pending && (
          <div className="hh-vault-step">
            <h2
              id="hh-vault-title"
              style={{
                margin: "0 0 8px",
                fontSize: 21,
                color: "var(--text-on-dark)",
              }}
            >
              Save your recovery code
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: 14,
                lineHeight: 1.6,
                color: "var(--muted-on-dark)",
              }}
            >
              Print it, download it, or put it in a password manager. It opens
              your vault on a new device or if you lose your passkey.
            </p>
            <div className="hh-vault-code" aria-label="Your recovery code">
              {pending.recoveryCode}
            </div>
            <div className="hh-vault-row" style={{ marginBottom: 14 }}>
              <button
                className="hh-vault-btn"
                onClick={() => void saveKit(pending.recoveryCode, username)}
              >
                Download kit
              </button>
              <button
                className="hh-vault-btn"
                onClick={() => printKit(pending.recoveryCode, username)}
              >
                Print
              </button>
              <button
                className="hh-vault-btn"
                onClick={() =>
                  navigator.clipboard
                    ?.writeText(pending.recoveryCode)
                    .catch(() => {})
                }
              >
                Copy
              </button>
            </div>
            <label
              style={{
                display: "flex",
                gap: 10,
                alignItems: "flex-start",
                fontSize: 14,
                color: "var(--text-on-dark)",
                marginBottom: 12,
              }}
            >
              <input
                type="checkbox"
                checked={saved}
                onChange={(e) => setSaved(e.target.checked)}
                style={{ marginTop: 4 }}
              />
              <span>
                I saved my recovery code somewhere safe, away from this device.
              </span>
            </label>
            {saved && (
              <div className="hh-vault-step" style={{ marginBottom: 14 }}>
                <label
                  htmlFor="hh-vault-confirm"
                  style={{
                    display: "block",
                    fontSize: 13,
                    color: "var(--muted-on-dark)",
                    marginBottom: 6,
                  }}
                >
                  To check, type the last group of 4 characters:
                </label>
                <input
                  id="hh-vault-confirm"
                  className="hh-vault-input"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  maxLength={4}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  style={{ maxWidth: 140 }}
                />
              </div>
            )}
            <div className="hh-vault-row">
              <button
                className="hh-vault-btn primary"
                disabled={!saved || !confirmed}
                onClick={() =>
                  canPasskey ? setStep("passkey") : finish(pending)
                }
              >
                {canPasskey ? "Next" : "Turn on my vault"}
              </button>
              <button className="hh-vault-btn" onClick={close}>
                Cancel
              </button>
            </div>
            {error && (
              <p className="hh-vault-error" role="alert">
                {error}
              </p>
            )}
          </div>
        )}

        {step === "passkey" && pending && (
          <div className="hh-vault-step">
            <h2
              id="hh-vault-title"
              style={{
                margin: "0 0 8px",
                fontSize: 21,
                color: "var(--text-on-dark)",
              }}
            >
              Add a passkey
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: 14,
                lineHeight: 1.6,
                color: "var(--muted-on-dark)",
              }}
            >
              A passkey lives in your phone or password manager and unlocks your
              vault with Face ID, a fingerprint or your PIN. No password to
              remember.
            </p>
            {passkeyNote && (
              <p style={{ marginTop: 12, fontSize: 13, color: "#fbbf24" }}>
                {passkeyNote}
              </p>
            )}
            <div className="hh-vault-row" style={{ marginTop: 16 }}>
              {!passkeyNote && (
                <button
                  className="hh-vault-btn primary"
                  disabled={busy}
                  onClick={addPasskey}
                >
                  {busy ? "Waiting for your passkey…" : "Add a passkey"}
                </button>
              )}
              <button
                className={`hh-vault-btn${passkeyNote ? " primary" : ""}`}
                disabled={busy}
                onClick={() => finish(pending)}
              >
                {passkeyNote
                  ? "Turn on my vault"
                  : "Skip, use my recovery code"}
              </button>
            </div>
            {error && (
              <p className="hh-vault-error" role="alert">
                {error}
              </p>
            )}
          </div>
        )}

        {step === "saving" && (
          <div className="hh-vault-step" aria-live="polite">
            <h2
              id="hh-vault-title"
              style={{
                margin: "0 0 8px",
                fontSize: 21,
                color: "var(--text-on-dark)",
              }}
            >
              Locking your notes…
            </h2>
            <p
              style={{ margin: 0, fontSize: 14, color: "var(--muted-on-dark)" }}
            >
              This only takes a moment.
            </p>
          </div>
        )}

        {step === "done" && (
          <div className="hh-vault-step" aria-live="polite">
            <h2
              id="hh-vault-title"
              style={{
                margin: "0 0 8px",
                fontSize: 21,
                color: "var(--text-on-dark)",
              }}
            >
              Your vault is on 🔒
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: 15,
                lineHeight: 1.65,
                color: "var(--muted-on-dark)",
              }}
            >
              {localNoteCount > 0
                ? `Your ${localNoteCount} note${localNoteCount === 1 ? "" : "s"} from this device ${localNoteCount === 1 ? "is" : "are"} moving in now. `
                : ""}
              New notes are encrypted on this device before they’re saved, and
              they’ll be on your other devices once you unlock there.
            </p>
            <p
              style={{
                marginTop: 10,
                fontSize: 13,
                color: "var(--muted-on-dark)",
              }}
            >
              Want to go deeper?{" "}
              <Link
                href="/learn/library/wallet-basics"
                style={{ color: "var(--accent)" }}
              >
                Learn how keys and recovery work
              </Link>
              .
            </p>
            <div className="hh-vault-row" style={{ marginTop: 16 }}>
              <button className="hh-vault-btn primary" onClick={close}>
                Done
              </button>
            </div>
          </div>
        )}

        {!pending && error && step === "why" && (
          <p className="hh-vault-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Unlock card ─────────────────────────────────────────────────────────────

function UnlockCard({
  fid,
  username,
  vault,
}: {
  fid: number;
  username?: string | null;
  vault: NotesVault;
}) {
  const info = vault.vault!;
  const hasPasskey = vaultHasPasskey(info);
  const [mode, setMode] = useState<"choose" | "code">(
    hasPasskey ? "choose" : "code",
  );
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offerPasskey, setOfferPasskey] = useState<{
    raw: Uint8Array<ArrayBuffer>;
    key: CryptoKey;
  } | null>(null);
  const [resetting, setResetting] = useState(false);
  const [resetText, setResetText] = useState("");

  async function withPasskey() {
    setBusy(true);
    setError(null);
    try {
      const { key } = await unlockWithPasskey(fid, info);
      await vault.unlocked(key);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function withCode() {
    setBusy(true);
    setError(null);
    try {
      const result = await unlockWithRecoveryCode(fid, info, code);
      setCode("");
      if (passkeysSupported()) setOfferPasskey(result);
      else await vault.unlocked(result.key);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function addPasskeyHere() {
    if (!offerPasskey) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await addPasskeyToVault(
        fid,
        info,
        offerPasskey.raw,
        username ? `@${username}` : `FID ${fid}`,
      );
      await vault.unlocked(offerPasskey.key, updated);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  if (offerPasskey) {
    return (
      <section className="hh-vault-card">
        <h2>Unlocked ✓</h2>
        <p>
          Add a passkey on this device so next time you can unlock with Face ID,
          a fingerprint or your PIN?
        </p>
        <div className="hh-vault-row" style={{ marginTop: 14 }}>
          <button
            className="hh-vault-btn primary"
            disabled={busy}
            onClick={addPasskeyHere}
          >
            {busy ? "Waiting for your passkey…" : "Add a passkey"}
          </button>
          <button
            className="hh-vault-btn"
            disabled={busy}
            onClick={() => vault.unlocked(offerPasskey.key)}
          >
            Not now
          </button>
        </div>
        {error && (
          <p className="hh-vault-error" role="alert">
            {error}
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="hh-vault-card" aria-labelledby="hh-vault-locked">
      <h2 id="hh-vault-locked">🔒 Your vault is locked on this device</h2>
      <p>
        Your notes are encrypted. Unlock once and this device will remember
        until you lock it.
      </p>
      {mode === "choose" ? (
        <div className="hh-vault-row" style={{ marginTop: 14 }}>
          <button
            className="hh-vault-btn primary"
            disabled={busy}
            onClick={withPasskey}
          >
            {busy ? "Waiting for your passkey…" : "Unlock with passkey"}
          </button>
          <button className="hh-vault-btn" onClick={() => setMode("code")}>
            Use recovery code
          </button>
        </div>
      ) : (
        <form
          style={{ marginTop: 14 }}
          onSubmit={(e) => {
            e.preventDefault();
            void withCode();
          }}
        >
          <label
            htmlFor="hh-vault-code"
            style={{
              display: "block",
              fontSize: 13,
              color: "var(--muted-on-dark)",
              marginBottom: 6,
            }}
          >
            Recovery code (starts with HHV1)
          </label>
          <input
            id="hh-vault-code"
            className="hh-vault-input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="HHV1-XXXX-XXXX-…"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
          />
          <div className="hh-vault-row" style={{ marginTop: 10 }}>
            <button
              className="hh-vault-btn primary"
              type="submit"
              disabled={busy || !code.trim()}
            >
              {busy ? "Unlocking…" : "Unlock"}
            </button>
            {hasPasskey && (
              <button
                type="button"
                className="hh-vault-btn"
                onClick={() => setMode("choose")}
              >
                Use passkey
              </button>
            )}
          </div>
        </form>
      )}
      {error && (
        <p className="hh-vault-error" role="alert">
          {error}
        </p>
      )}

      <div style={{ marginTop: 12 }}>
        {!resetting ? (
          <button className="hh-vault-link" onClick={() => setResetting(true)}>
            Lost your recovery code and passkey?
          </button>
        ) : (
          <div className="hh-vault-step" style={{ marginTop: 6 }}>
            <p style={{ fontSize: 13 }}>
              Without them, nobody can open the notes in this vault, including
              HomieHouse. You can erase the vault and start a new empty one.
              Type <strong>RESET MY VAULT</strong> to confirm.
            </p>
            <div className="hh-vault-row" style={{ marginTop: 8 }}>
              <input
                className="hh-vault-input"
                style={{ maxWidth: 220, fontFamily: "inherit" }}
                value={resetText}
                onChange={(e) => setResetText(e.target.value)}
                aria-label="Type RESET MY VAULT to confirm"
              />
              <button
                className="hh-vault-btn danger"
                disabled={resetText.trim() !== "RESET MY VAULT"}
                onClick={() => vault.reset()}
              >
                Erase vault
              </button>
              <button
                className="hh-vault-btn"
                onClick={() => setResetting(false)}
              >
                Keep it
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

// ─── Panel ───────────────────────────────────────────────────────────────────

export default function VaultPanel({
  fid,
  username,
  vault,
  localNoteCount,
}: VaultPanelProps) {
  // Reopen setup if it was already showing a recovery code in this tab.
  const [setupOpen, setSetupOpen] = useState(() => setupInProgress(fid));
  const closeRef = useRef<() => void>(() => setSetupOpen(false));
  const status = vault.status;

  // After a reload, reopen a setup that had already shown a recovery code on
  // this device, with the same code. Once a vault exists, a leftover setup is
  // stale, so drop it.
  useEffect(() => {
    if (!fid || setupOpen) return;
    let active = true;
    if (status === "none") {
      restoreSetupProgress(fid)
        .then((inProgress) => active && inProgress && setSetupOpen(true))
        .catch(() => {});
    } else if (status === "locked" || status === "unlocked") {
      void clearSetupProgress(fid);
    }
    return () => {
      active = false;
    };
  }, [fid, status, setupOpen]);

  let body: React.ReactNode = null;

  if (vault.status === "signed-out") {
    body = (
      <section className="hh-vault-card">
        <h2>Notes on this device only</h2>
        <p>
          Sign in to turn on your private vault: end-to-end encrypted notes that
          only you can read, on all your devices.
        </p>
      </section>
    );
  } else if (vault.status === "needs-session") {
    body = (
      <section className="hh-vault-card">
        <h2>Sign in again to use your vault</h2>
        <p>
          Your session doesn’t include vault access yet. Sign out and back in,
          and your private vault will be ready.
        </p>
      </section>
    );
  } else if (vault.status === "error") {
    body = (
      <section className="hh-vault-card">
        <h2>Couldn’t reach your vault</h2>
        <p>
          {vault.error ?? "Check your connection and try again."} Your notes on
          this device are safe.
        </p>
        <div className="hh-vault-row" style={{ marginTop: 12 }}>
          <button className="hh-vault-btn" onClick={() => vault.refresh()}>
            Try again
          </button>
        </div>
      </section>
    );
  } else if (vault.status === "none" && fid) {
    body = (
      <section className="hh-vault-card" aria-labelledby="hh-vault-none">
        <h2 id="hh-vault-none">Turn on your private vault</h2>
        <p>
          {localNoteCount > 0
            ? `Right now your ${localNoteCount} note${localNoteCount === 1 ? " lives" : "s live"} only in this browser. `
            : ""}
          Keep your notes and ideas yours, everywhere.
        </p>
        <ul className="hh-vault-points">
          <li>
            <span>🔒</span>
            <span>
              <strong>Only you can read them.</strong> Notes are encrypted on
              your device before they’re saved.
            </span>
          </li>
          <li>
            <span>📱</span>
            <span>
              <strong>On all your devices.</strong> Unlock on your phone and
              laptop.
            </span>
          </li>
          <li>
            <span>🔑</span>
            <span>
              <strong>You hold the keys.</strong> A passkey and a recovery kit,
              the same skills that protect a wallet.
            </span>
          </li>
        </ul>
        <button
          className="hh-vault-btn primary"
          onClick={() => setSetupOpen(true)}
        >
          Set up my vault
        </button>
      </section>
    );
  } else if (vault.status === "locked" && fid && vault.vault) {
    body = <UnlockCard fid={fid} username={username} vault={vault} />;
  } else if (vault.status === "unlocked") {
    const color =
      vault.syncState === "error"
        ? "#f87171"
        : vault.syncState === "saving"
          ? "#fbbf24"
          : "#34d399";
    const label =
      vault.syncState === "error"
        ? "Not saved yet"
        : vault.syncState === "saving"
          ? "Encrypting and saving…"
          : "Saved and encrypted";
    body = (
      <div className="hh-vault-status" aria-live="polite">
        <span>
          🔒 <strong>Private vault</strong>
          <span style={{ color: "var(--muted-on-dark)", marginLeft: 8 }}>
            <span className="hh-vault-dot" style={{ background: color }} />
            {label}
          </span>
          {vault.remote?.unreadable ? (
            <span style={{ color: "#fbbf24", marginLeft: 8 }}>
              {vault.remote.unreadable} note
              {vault.remote.unreadable === 1 ? "" : "s"} couldn’t be opened
            </span>
          ) : null}
        </span>
        <span className="hh-vault-row">
          {vault.syncState === "error" && (
            <button className="hh-vault-link" onClick={() => vault.refresh()}>
              Retry
            </button>
          )}
          <button className="hh-vault-link" onClick={() => vault.lock()}>
            Lock this device
          </button>
        </span>
      </div>
    );
  }

  return (
    <>
      <style>{STYLES}</style>
      {body}
      {setupOpen && fid && (
        <SetupSheet
          fid={fid}
          username={username}
          localNoteCount={localNoteCount}
          onClose={() => closeRef.current()}
          onDone={(key) => vault.unlocked(key)}
        />
      )}
    </>
  );
}
