/**
 * Keeps an unlocked vault key on this device so people don't unlock on every
 * visit. The key is stored in IndexedDB as a non-extractable CryptoKey: page
 * scripts can use it to encrypt and decrypt, but cannot read its bytes.
 * "Lock this device" deletes it.
 */

const DB_NAME = "hh-vault";
const STORE = "keys";

interface StoredKey {
  fid: number;
  vaultId: string;
  key: CryptoKey;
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

export async function loadDeviceKey(
  fid: number,
  vaultId: string,
): Promise<CryptoKey | null> {
  try {
    const stored = await run<StoredKey | undefined>("readonly", (store) =>
      store.get(fid),
    );
    return stored && stored.vaultId === vaultId ? stored.key : null;
  } catch {
    return null;
  }
}

export async function saveDeviceKey(
  fid: number,
  vaultId: string,
  key: CryptoKey,
): Promise<void> {
  try {
    await run("readwrite", (store) =>
      store.put({ fid, vaultId, key } satisfies StoredKey),
    );
  } catch {
    // Private browsing can block IndexedDB; the vault still works for this visit.
  }
}

export async function forgetDeviceKey(fid: number): Promise<void> {
  try {
    await run("readwrite", (store) => store.delete(fid));
  } catch {
    /* ignore */
  }
}
