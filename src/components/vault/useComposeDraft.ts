"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  type ComposeDraft,
  decryptDraft,
  fetchVault,
  pushDraft,
} from "@/lib/vault/client";
import { loadDeviceKey } from "@/lib/vault/device-store";

/** Where drafts lived before the vault, and still live when it's off or locked. */
export const LOCAL_DRAFT_KEY = "hh_compose_draft";

/** Vault saves wait for a pause in typing so each keystroke isn't a request. */
const VAULT_SAVE_DELAY_MS = 2000;

export function readLocalDraft(): ComposeDraft | null {
  try {
    const raw = localStorage.getItem(LOCAL_DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as ComposeDraft;
    if (!draft || typeof draft !== "object") return null;
    return { ...draft, timestamp: Number(draft.timestamp) || 0 };
  } catch {
    return null;
  }
}

function writeLocalDraft(draft: ComposeDraft) {
  try {
    localStorage.setItem(LOCAL_DRAFT_KEY, JSON.stringify(draft));
  } catch {}
}

function removeLocalDraft() {
  try {
    localStorage.removeItem(LOCAL_DRAFT_KEY);
  } catch {}
}

/**
 * Which draft to offer when both the vault and this browser have one:
 * the most recently edited, so nothing newer is lost when moving it in.
 */
export function pickNewerDraft(
  vault: ComposeDraft | null,
  local: ComposeDraft | null,
): ComposeDraft | null {
  if (!vault) return local;
  if (!local) return vault;
  return local.timestamp > vault.timestamp ? local : vault;
}

export interface ComposeDraftStore {
  /** True when drafts are saved encrypted in the vault, not in the browser. */
  secure: boolean;
  /** Looks for a saved draft. Call when the compose window opens. */
  load: () => Promise<ComposeDraft | null>;
  /** Saves the draft: in the vault when it's unlocked here, otherwise in the browser. */
  save: (draft: ComposeDraft) => void;
  /** Sends a vault save that is still waiting for a pause in typing. */
  flush: () => Promise<void>;
  /** Removes the draft everywhere, e.g. after posting or discarding. */
  clear: () => Promise<void>;
}

/**
 * Compose drafts, end-to-end encrypted when the person's vault is unlocked on
 * this device. The compose window never unlocks the vault itself: a locked or
 * missing vault (or any vault error) falls back to the browser, as before.
 */
export function useComposeDraft(
  fid: number | null | undefined,
): ComposeDraftStore {
  const [secure, setSecure] = useState(false);
  const vaultRef = useRef<{ key: CryptoKey; vaultId: string } | null>(null);
  const pendingRef = useRef<ComposeDraft | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());

  const fallBackToBrowser = useCallback(() => {
    vaultRef.current = null;
    setSecure(false);
  }, []);

  /** Runs vault writes one at a time, in order. */
  const enqueue = useCallback((write: () => Promise<void>) => {
    const next = queueRef.current.then(write, write);
    queueRef.current = next.catch(() => {});
    return next;
  }, []);

  const writeToVault = useCallback(
    (draft: ComposeDraft | null) => {
      const target = vaultRef.current;
      if (!fid || !target) return Promise.resolve();
      return enqueue(async () => {
        try {
          await pushDraft({ ...target, fid, draft });
          // The vault has it now, so drop any plain copy left in the browser.
          removeLocalDraft();
        } catch {
          // Keep the text safe on this device if the vault can't be reached.
          if (draft) writeLocalDraft(draft);
          fallBackToBrowser();
        }
      });
    },
    [fid, enqueue, fallBackToBrowser],
  );

  const flush = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const draft = pendingRef.current;
    pendingRef.current = null;
    if (draft) await writeToVault(draft);
  }, [writeToVault]);

  const load = useCallback(async () => {
    const local = readLocalDraft();
    if (!fid) {
      fallBackToBrowser();
      return local;
    }
    try {
      const { vault, items } = await fetchVault({ kind: "draft" });
      const key = vault ? await loadDeviceKey(fid, vault.vaultId) : null;
      if (!vault || !key) {
        fallBackToBrowser();
        return local;
      }
      vaultRef.current = { key, vaultId: vault.vaultId };
      setSecure(true);
      const fromVault = await decryptDraft(key, fid, items);
      const draft = pickNewerDraft(fromVault, local);
      if (local) {
        // Move the browser draft into the vault (or drop it if the vault's is newer).
        if (draft === local) await writeToVault(local);
        else removeLocalDraft();
      }
      return draft;
    } catch {
      fallBackToBrowser();
      return local;
    }
  }, [fid, fallBackToBrowser, writeToVault]);

  const save = useCallback(
    (draft: ComposeDraft) => {
      if (!vaultRef.current) {
        writeLocalDraft(draft);
        return;
      }
      pendingRef.current = draft;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        void flush();
      }, VAULT_SAVE_DELAY_MS);
    },
    [flush],
  );

  const clear = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingRef.current = null;
    removeLocalDraft();
    if (vaultRef.current) await writeToVault(null);
  }, [writeToVault]);

  // Don't lose the last few seconds of typing when the app is backgrounded.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      void flush();
    };
  }, [flush]);

  // A different account must never read or write this one's vault.
  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    pendingRef.current = null;
    vaultRef.current = null;
    setSecure(false);
  }, [fid]);

  return { secure, load, save, flush, clear };
}
