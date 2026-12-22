/**
 * Keeps an unfinished vault setup on this device, so it survives a reload.
 *
 * On a phone, saving the recovery kit can leave the page: a web app added to
 * the Home Screen opens the file in its own viewer, and switching to Notes or
 * Files can make the system reload the app. Setup progress that lived only in
 * memory was lost then, and the next visit started over with a new code that
 * no longer matched the kit the person had just saved.
 *
 * The unfinished setup holds the raw vault key and the recovery code, so it is
 * never stored as it is. It is encrypted with a non-extractable AES-GCM key
 * kept beside it in IndexedDB: page scripts can use that key, but nothing can
 * read its bytes. That is the same protection the unlocked device key gets in
 * device-store.ts. The record is deleted as soon as setup is saved, cancelled
 * or closed, and is ignored once it is a day old.
 */

import type { KeyWrapper } from "./crypto";

const DB_NAME = "hh-vault-setup";
const STORE = "setup";
/** An unfinished setup older than this starts over. */
export const SETUP_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type StoredSetupStep = "code" | "passkey";

export interface StoredSetup {
  vaultId: string;
  raw: Uint8Array<ArrayBuffer>;
  recoveryCode: string;
  wrappers: KeyWrapper[];
  step: StoredSetupStep;
  saved: boolean;
  confirm: string;
}

interface SetupRecord {
  fid: number;
  key: CryptoKey;
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
  savedAt: number;
}

interface Plain extends Omit<StoredSetup, "raw"> {
  raw: number[];
}

function available(): boolean {
  return (
    typeof indexedDB !== "undefined" &&
    typeof crypto !== "undefined" &&
    !!crypto.subtle
  );
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { keyPath: "fid" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest,
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = action(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result as T);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function saveSetup(
  fid: number,
  setup: StoredSetup,
): Promise<void> {
  if (!available()) return;
  try {
    const key = await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plain: Plain = { ...setup, raw: Array.from(setup.raw) };
    const data = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode(JSON.stringify(plain)),
    );
    await run("readwrite", (store) =>
      store.put({ fid, key, iv, data, savedAt: Date.now() } satisfies SetupRecord),
    );
  } catch {
    // Private browsing can block IndexedDB; setup still works for this visit.
  }
}

export async function loadSetup(
  fid: number,
  now = Date.now(),
): Promise<StoredSetup | null> {
  if (!available()) return null;
  try {
    const record = await run<SetupRecord | undefined>("readonly", (store) =>
      store.get(fid),
    );
    if (!record) return null;
    if (now - record.savedAt > SETUP_MAX_AGE_MS) {
      await forgetSetup(fid);
      return null;
    }
    const bytes = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: record.iv },
      record.key,
      record.data,
    );
    const plain = JSON.parse(new TextDecoder().decode(bytes)) as Plain;
    if (plain.step !== "code" && plain.step !== "passkey") return null;
    return { ...plain, raw: new Uint8Array(plain.raw) };
  } catch {
    return null;
  }
}

export async function forgetSetup(fid: number): Promise<void> {
  if (!available()) return;
  try {
    await run("readwrite", (store) => store.delete(fid));
  } catch {
    /* ignore */
  }
}
