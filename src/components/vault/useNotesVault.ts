"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { EncryptedItem } from "@/lib/vault/crypto";
import {
  VaultSessionError,
  type VaultInfo,
  type VaultNote,
  decryptNotes,
  fetchVault,
  pushNotes,
  resetVaultOnServer,
} from "@/lib/vault/client";
import { forgetDeviceKey, loadDeviceKey } from "@/lib/vault/device-store";

export type VaultStatus =
  | "signed-out"
  | "loading"
  | "none"
  | "locked"
  | "unlocked"
  | "needs-session"
  | "error";

export type SyncState = "synced" | "saving" | "error";

export interface NotesVault {
  status: VaultStatus;
  vault: VaultInfo | null;
  error: string | null;
  syncState: SyncState;
  /** Decrypted notes from the vault; set each time the vault is (re)loaded. */
  remote: {
    notes: VaultNote[];
    deleted: Set<string>;
    unreadable: number;
    loadedAt: number;
  } | null;
  /** Called after setup or unlock with the key now on this device. */
  unlocked: (key: CryptoKey, vault?: VaultInfo) => Promise<void>;
  /** Encrypts and saves changes. Resolves true when the server has them. */
  push: (upserts: VaultNote[], deletes: string[]) => Promise<boolean>;
  refresh: () => Promise<void>;
  lock: () => Promise<void>;
  reset: () => Promise<void>;
}

export function useNotesVault(fid: number | null | undefined): NotesVault {
  const [status, setStatus] = useState<VaultStatus>(
    fid ? "loading" : "signed-out",
  );
  const [vault, setVault] = useState<VaultInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<SyncState>("synced");
  const [remote, setRemote] = useState<NotesVault["remote"]>(null);
  const keyRef = useRef<CryptoKey | null>(null);
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());

  const fail = useCallback((err: unknown) => {
    if (err instanceof VaultSessionError) {
      setStatus("needs-session");
      setError(err.message);
      return;
    }
    setError(
      err instanceof Error
        ? err.message
        : "Something went wrong with your vault.",
    );
  }, []);

  const loadNotes = useCallback(
    async (key: CryptoKey, items: EncryptedItem[]) => {
      if (!fid) return;
      const result = await decryptNotes(key, fid, items);
      keyRef.current = key;
      setRemote({ ...result, loadedAt: Date.now() });
      setStatus("unlocked");
    },
    [fid],
  );

  const refresh = useCallback(async () => {
    if (!fid) {
      setStatus("signed-out");
      return;
    }
    setError(null);
    try {
      const { vault: info, items } = await fetchVault();
      setVault(info);
      if (!info) {
        keyRef.current = null;
        setRemote(null);
        setStatus("none");
        return;
      }
      const key = keyRef.current ?? (await loadDeviceKey(fid, info.vaultId));
      if (!key) {
        setStatus("locked");
        return;
      }
      await loadNotes(key, items);
    } catch (err) {
      setStatus((current) => (current === "loading" ? "error" : current));
      fail(err);
    }
  }, [fid, fail, loadNotes]);

  useEffect(() => {
    keyRef.current = null;
    setRemote(null);
    setVault(null);
    setStatus(fid ? "loading" : "signed-out");
    if (fid) void refresh();
  }, [fid]);

  const unlocked = useCallback(
    async (key: CryptoKey, info?: VaultInfo) => {
      keyRef.current = key;
      if (info) setVault(info);
      try {
        const { vault: fresh, items } = await fetchVault();
        if (fresh) setVault(fresh);
        await loadNotes(key, items);
      } catch (err) {
        fail(err);
      }
    },
    [fail, loadNotes],
  );

  const push = useCallback(
    (upserts: VaultNote[], deletes: string[]) => {
      const run = async () => {
        const key = keyRef.current;
        if (!fid || !key || !vault) return false;
        setSyncState("saving");
        try {
          const stale = await pushNotes({
            key,
            fid,
            vaultId: vault.vaultId,
            upserts,
            deletes,
          });
          setSyncState("synced");
          // Another device saved something newer: pull it in.
          if (stale.length) void refresh();
          return true;
        } catch (err) {
          setSyncState("error");
          fail(err);
          return false;
        }
      };
      const next = queueRef.current.then(run, run);
      queueRef.current = next;
      return next;
    },
    [fid, vault, fail, refresh],
  );

  const lock = useCallback(async () => {
    if (fid) await forgetDeviceKey(fid);
    keyRef.current = null;
    setRemote(null);
    setStatus(vault ? "locked" : "none");
  }, [fid, vault]);

  const reset = useCallback(async () => {
    try {
      await resetVaultOnServer();
      if (fid) await forgetDeviceKey(fid);
      keyRef.current = null;
      setRemote(null);
      setVault(null);
      setStatus("none");
    } catch (err) {
      fail(err);
    }
  }, [fid, fail]);

  return {
    status,
    vault,
    error,
    syncState,
    remote,
    unlocked,
    push,
    refresh,
    lock,
    reset,
  };
}

/**
 * Merges notes from the vault with notes saved on this device (by other
 * screens, or before the vault existed). The newest edit of each note wins,
 * and notes deleted on another device stay deleted.
 */
export function mergeNotes<T extends { id: string; updatedAt: string }>(
  remote: T[],
  local: T[],
  deleted: Set<string>,
): T[] {
  const byId = new Map<string, T>();
  for (const note of remote) byId.set(note.id, note);
  for (const note of local) {
    if (deleted.has(note.id)) continue;
    const existing = byId.get(note.id);
    if (
      !existing ||
      Date.parse(note.updatedAt) > Date.parse(existing.updatedAt)
    )
      byId.set(note.id, note);
  }
  return [...byId.values()].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
  );
}

/** What changed since the last sync: notes to upload and ids to delete. */
export function diffNotes<T extends { id: string; updatedAt: string }>(
  notes: T[],
  baseline: Map<string, string>,
): { upserts: T[]; deletes: string[] } {
  const current = new Set(notes.map((n) => n.id));
  return {
    upserts: notes.filter((n) => baseline.get(n.id) !== n.updatedAt),
    deletes: [...baseline.keys()].filter((id) => !current.has(id)),
  };
}
