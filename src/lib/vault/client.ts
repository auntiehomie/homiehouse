"use client";

/**
 * Browser side of the vault: setup, unlock and encrypted sync.
 * Plaintext never leaves this file's callers; only ciphertext is sent.
 */

import { getAuthHeaders } from "@/lib/client-auth";
import {
  type EncryptedItem,
  type KeyWrapper,
  decryptItem,
  encodeRecoveryCode,
  encryptItem,
  fromBase64,
  generateRecoverySecret,
  generateVaultKeyBytes,
  importVaultKey,
  parseRecoveryCode,
  randomBytes,
  randomId,
  unwrapVaultKey,
  wrapVaultKey,
} from "./crypto";
import { createVaultPasskey, evaluatePasskey } from "./passkey";
import { saveDeviceKey } from "./device-store";

export interface VaultInfo {
  vaultId: string;
  wrappers: KeyWrapper[];
  createdAt: string;
}

export class VaultSessionError extends Error {
  constructor() {
    super("Sign in again to use your private vault.");
    this.name = "VaultSessionError";
  }
}

function headers(scope?: string): Record<string, string> {
  const auth = getAuthHeaders(scope);
  if (!auth) throw new VaultSessionError();
  return {
    "Content-Type": "application/json",
    ...(auth as unknown as Record<string, string>),
  };
}

async function call<T>(
  method: string,
  url: string,
  body?: unknown,
): Promise<T> {
  const response = await fetch(url, {
    method,
    cache: "no-store",
    headers: headers(method === "GET" ? undefined : "write:vault"),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 403)
    throw new VaultSessionError();
  if (!response.ok)
    throw new Error(data?.error || `Vault request failed (${response.status})`);
  return data as T;
}

export async function fetchVault(options?: {
  kind?: EncryptedItem["kind"];
}): Promise<{
  vault: VaultInfo | null;
  items: EncryptedItem[];
}> {
  const data = await call<{ vault: VaultInfo | null; items: EncryptedItem[] }>(
    "GET",
    options?.kind ? `/api/vault?kind=${options.kind}` : "/api/vault",
  );
  return { vault: data.vault, items: data.items ?? [] };
}

// ─── Setup ───────────────────────────────────────────────────────────────────

/** A vault that exists only in memory until the person has saved their recovery code. */
export interface PendingVault {
  vaultId: string;
  raw: Uint8Array<ArrayBuffer>;
  recoveryCode: string;
  wrappers: KeyWrapper[];
}

export async function prepareVault(fid: number): Promise<PendingVault> {
  const raw = generateVaultKeyBytes();
  const recoverySecret = generateRecoverySecret();
  const recoveryWrapper = await wrapVaultKey({
    vaultKey: raw,
    secret: recoverySecret,
    kind: "recovery",
    fid,
  });
  return {
    vaultId: randomId(),
    raw,
    recoveryCode: encodeRecoveryCode(recoverySecret),
    wrappers: [recoveryWrapper],
  };
}

export async function createPasskeyWrapper(
  fid: number,
  raw: Uint8Array<ArrayBuffer>,
  label: string,
): Promise<KeyWrapper> {
  const salt = randomBytes(32);
  const { secret, credentialId } = await createVaultPasskey({
    fid,
    label,
    salt,
  });
  return wrapVaultKey({
    vaultKey: raw,
    secret,
    kind: "passkey",
    fid,
    salt,
    credentialId,
  });
}

/** Uploads the wrapped keys and keeps the unlocked key on this device. */
export async function commitVault(
  fid: number,
  pending: PendingVault,
): Promise<CryptoKey> {
  await call("POST", "/api/vault", {
    vaultId: pending.vaultId,
    wrappers: pending.wrappers,
  });
  return rememberKey(fid, pending.vaultId, pending.raw);
}

export async function addPasskeyToVault(
  fid: number,
  vault: VaultInfo,
  raw: Uint8Array<ArrayBuffer>,
  label: string,
) {
  const wrapper = await createPasskeyWrapper(fid, raw, label);
  const wrappers = [...vault.wrappers, wrapper];
  await call("PATCH", "/api/vault", { vaultId: vault.vaultId, wrappers });
  return { ...vault, wrappers };
}

async function rememberKey(
  fid: number,
  vaultId: string,
  raw: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  const key = await importVaultKey(raw);
  await saveDeviceKey(fid, vaultId, key);
  return key;
}

// ─── Unlock ──────────────────────────────────────────────────────────────────

export interface Unlocked {
  key: CryptoKey;
  /** Raw key bytes, only kept in memory long enough to offer adding a passkey. */
  raw: Uint8Array<ArrayBuffer>;
}

export async function unlockWithRecoveryCode(
  fid: number,
  vault: VaultInfo,
  code: string,
): Promise<Unlocked> {
  const secret = parseRecoveryCode(code);
  if (!secret)
    throw new Error(
      "That doesn’t look like a recovery code. It starts with HHV1 and has 8 groups of 4.",
    );
  const wrapper = vault.wrappers.find((w) => w.kind === "recovery");
  if (!wrapper) throw new Error("This vault has no recovery code.");
  const raw = await unwrapVaultKey(wrapper, secret, fid);
  return { key: await rememberKey(fid, vault.vaultId, raw), raw };
}

export function vaultHasPasskey(vault: VaultInfo): boolean {
  return vault.wrappers.some((w) => w.kind === "passkey");
}

export async function unlockWithPasskey(
  fid: number,
  vault: VaultInfo,
): Promise<Unlocked> {
  const passkeys = vault.wrappers.filter(
    (w) => w.kind === "passkey" && w.credentialId,
  );
  const { secret, credentialId } = await evaluatePasskey(
    passkeys.map((w) => ({
      credentialId: w.credentialId!,
      salt: fromBase64(w.salt),
    })),
  );
  const wrapper = passkeys.find((w) => w.credentialId === credentialId);
  if (!wrapper)
    throw new Error("That passkey isn\u2019t linked to this vault.");
  const raw = await unwrapVaultKey(wrapper, secret, fid);
  return { key: await rememberKey(fid, vault.vaultId, raw), raw };
}

// ─── Notes sync ──────────────────────────────────────────────────────────────

export interface VaultNote {
  id: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  source?: string;
}

export async function decryptNotes(
  key: CryptoKey,
  fid: number,
  items: EncryptedItem[],
): Promise<{ notes: VaultNote[]; deleted: Set<string>; unreadable: number }> {
  const notes: VaultNote[] = [];
  const deleted = new Set<string>();
  let unreadable = 0;
  for (const item of items) {
    if (item.kind !== "note") continue;
    if (item.deleted) {
      deleted.add(item.id);
      continue;
    }
    try {
      const note = await decryptItem<VaultNote>({ key, fid, item });
      notes.push({ ...note, id: item.id });
    } catch {
      unreadable++;
    }
  }
  return { notes, deleted, unreadable };
}

export async function pushNotes(params: {
  key: CryptoKey;
  fid: number;
  vaultId: string;
  upserts: VaultNote[];
  deletes: string[];
}): Promise<string[]> {
  const now = new Date().toISOString();
  const items: EncryptedItem[] = [
    ...(await Promise.all(
      params.upserts.map((note) =>
        encryptItem({
          key: params.key,
          fid: params.fid,
          id: note.id,
          kind: "note",
          value: note,
          updatedAt: note.updatedAt,
        }),
      ),
    )),
    ...params.deletes.map((id) => ({
      id,
      kind: "note" as const,
      iv: "",
      ciphertext: "",
      updatedAt: now,
      deleted: true,
    })),
  ];
  const stale: string[] = [];
  for (let i = 0; i < items.length; i += 100) {
    const result = await call<{ stale?: string[] }>("PUT", "/api/vault/items", {
      vaultId: params.vaultId,
      items: items.slice(i, i + 100),
    });
    stale.push(...(result.stale ?? []));
  }
  return stale;
}

// ─── Compose drafts ──────────────────────────────────────────────────────────

/** The unfinished cast in the compose window. One per person, like before. */
export interface ComposeDraft {
  text: string;
  imageUrls?: string[];
  stickerUrls?: string[];
  selectedChannel?: string;
  /** Older browser drafts kept a single image here. */
  imageUrl?: string;
  /** Milliseconds since 1970, when the draft was last edited. */
  timestamp: number;
}

/** Drafts share one vault item, so every device sees the latest one. */
export const COMPOSE_DRAFT_ID = "compose";

/** The current draft from vault items, or null if there is none or it was cleared. */
export async function decryptDraft(
  key: CryptoKey,
  fid: number,
  items: EncryptedItem[],
): Promise<ComposeDraft | null> {
  const item = items.find(
    (i) => i.kind === "draft" && i.id === COMPOSE_DRAFT_ID,
  );
  if (!item || item.deleted) return null;
  try {
    return await decryptItem<ComposeDraft>({ key, fid, item });
  } catch {
    return null;
  }
}

/** Encrypts and saves the draft, or clears it when `draft` is null. */
export async function pushDraft(params: {
  key: CryptoKey;
  fid: number;
  vaultId: string;
  draft: ComposeDraft | null;
}): Promise<void> {
  const updatedAt = new Date(
    params.draft ? params.draft.timestamp : Date.now(),
  ).toISOString();
  const item: EncryptedItem = params.draft
    ? await encryptItem({
        key: params.key,
        fid: params.fid,
        id: COMPOSE_DRAFT_ID,
        kind: "draft",
        value: params.draft,
        updatedAt,
      })
    : {
        id: COMPOSE_DRAFT_ID,
        kind: "draft",
        iv: "",
        ciphertext: "",
        updatedAt,
        deleted: true,
      };
  await call("PUT", "/api/vault/items", {
    vaultId: params.vaultId,
    items: [item],
  });
}

export async function resetVaultOnServer(): Promise<void> {
  await call("DELETE", "/api/vault", { confirm: "RESET MY VAULT" });
}

/** Text for the downloadable / printable recovery kit. */
export function recoveryKitText(
  code: string,
  username?: string | null,
): string {
  return [
    "HomieHouse vault recovery kit",
    "=============================",
    "",
    username ? `Account: @${username}` : "",
    `Created: ${new Date().toLocaleDateString()}`,
    "",
    "Recovery code:",
    code,
    "",
    "This code is the only way to open your private notes if you lose your passkey or device.",
    "HomieHouse cannot read your notes and cannot reset this code for you.",
    "",
    "Keep it safe:",
    "- Print it or write it down and store it somewhere you keep important papers.",
    "- Or save it in a password manager.",
    "- Never share it. HomieHouse staff will never ask for it.",
    "- This is not a wallet recovery phrase. Never type a wallet phrase into a website.",
  ]
    .filter((line, index, all) => line !== "" || all[index - 1] !== "")
    .join("\n");
}
