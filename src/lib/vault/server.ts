/**
 * Server side of the encrypted vault. It stores and returns ciphertext only:
 * nothing here can read a note. See src/lib/vault/crypto.ts for the design.
 */

import { getDb } from "@/lib/db";
import type { EncryptedItem, KeyWrapper } from "./crypto";

export const VAULT_LIMITS = {
  maxWrappers: 10,
  maxItems: 5000,
  maxBatch: 100,
  /** Base64 ciphertext per item (~150 KB of text). */
  maxCiphertextChars: 200_000,
  maxIdChars: 64,
};

export const VAULT_RESET_CONFIRMATION = "RESET MY VAULT";

const CREATE_KEYS_SQL = `
  CREATE TABLE IF NOT EXISTS vault_keys (
    fid         BIGINT PRIMARY KEY,
    vault_id    TEXT        NOT NULL,
    version     INTEGER     NOT NULL DEFAULT 1,
    wrappers    JSONB       NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`;

const CREATE_ITEMS_SQL = `
  CREATE TABLE IF NOT EXISTS vault_items (
    fid         BIGINT      NOT NULL,
    item_id     TEXT        NOT NULL,
    kind        TEXT        NOT NULL,
    iv          TEXT        NOT NULL,
    ciphertext  TEXT        NOT NULL,
    deleted     BOOLEAN     NOT NULL DEFAULT FALSE,
    updated_at  TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (fid, item_id)
  );
`;

let ensured: Promise<void> | null = null;
export function ensureVaultTables(): Promise<void> {
  ensured ??= getDb()
    .query(CREATE_KEYS_SQL)
    .then(() => getDb().query(CREATE_ITEMS_SQL))
    .then(() => undefined)
    .catch((error) => {
      ensured = null;
      throw error;
    });
  return ensured;
}

// ─── Validation (pure, tested) ───────────────────────────────────────────────

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const BASE64URL = /^[A-Za-z0-9_-]+$/;
const ID = /^[A-Za-z0-9_.:-]+$/;

const isString = (value: unknown): value is string => typeof value === "string";
const isBase64 = (value: unknown, max: number): value is string =>
  isString(value) &&
  value.length > 0 &&
  value.length <= max &&
  BASE64.test(value);
const isId = (value: unknown): value is string =>
  isString(value) &&
  value.length > 0 &&
  value.length <= VAULT_LIMITS.maxIdChars &&
  ID.test(value);
const isIsoDate = (value: unknown): value is string =>
  isString(value) && value.length <= 40 && !Number.isNaN(Date.parse(value));

export function parseWrappers(input: unknown): KeyWrapper[] | null {
  if (
    !Array.isArray(input) ||
    input.length === 0 ||
    input.length > VAULT_LIMITS.maxWrappers
  )
    return null;
  const out: KeyWrapper[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const w = raw as Record<string, unknown>;
    if (!isId(w.id) || (w.kind !== "recovery" && w.kind !== "passkey"))
      return null;
    if (
      !isBase64(w.salt, 100) ||
      !isBase64(w.iv, 40) ||
      !isBase64(w.wrapped, 200) ||
      !isIsoDate(w.createdAt)
    )
      return null;
    if (
      w.kind === "passkey" &&
      !(
        isString(w.credentialId) &&
        w.credentialId.length <= 1400 &&
        BASE64URL.test(w.credentialId)
      )
    ) {
      return null;
    }
    out.push({
      id: w.id,
      kind: w.kind,
      salt: w.salt,
      iv: w.iv,
      wrapped: w.wrapped,
      createdAt: w.createdAt,
      ...(w.kind === "passkey"
        ? { credentialId: w.credentialId as string }
        : {}),
    });
  }
  // Every vault must keep a recovery code: a lost passkey must never lock someone out.
  if (!out.some((w) => w.kind === "recovery")) return null;
  return out;
}

export function parseItems(input: unknown): EncryptedItem[] | null {
  if (
    !Array.isArray(input) ||
    input.length === 0 ||
    input.length > VAULT_LIMITS.maxBatch
  )
    return null;
  const out: EncryptedItem[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const item = raw as Record<string, unknown>;
    if (
      !isId(item.id) ||
      (item.kind !== "note" && item.kind !== "draft") ||
      !isIsoDate(item.updatedAt)
    )
      return null;
    if (item.deleted === true) {
      // Tombstones carry no content.
      out.push({
        id: item.id,
        kind: item.kind,
        iv: "",
        ciphertext: "",
        updatedAt: item.updatedAt,
        deleted: true,
      });
      continue;
    }
    if (
      !isBase64(item.iv, 40) ||
      !isBase64(item.ciphertext, VAULT_LIMITS.maxCiphertextChars)
    )
      return null;
    out.push({
      id: item.id,
      kind: item.kind,
      iv: item.iv,
      ciphertext: item.ciphertext,
      updatedAt: item.updatedAt,
    });
  }
  return out;
}

// ─── Storage ─────────────────────────────────────────────────────────────────

export interface VaultRecord {
  vaultId: string;
  version: number;
  wrappers: KeyWrapper[];
  createdAt: string;
}

function toIso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

export async function getVault(fid: number): Promise<VaultRecord | null> {
  await ensureVaultTables();
  const { rows } = await getDb().query(
    "SELECT vault_id, version, wrappers, created_at FROM vault_keys WHERE fid = $1",
    [fid],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    vaultId: row.vault_id,
    version: row.version,
    wrappers: row.wrappers,
    createdAt: toIso(row.created_at),
  };
}

/** Creates the vault. Returns false if one already exists. */
export async function createVault(
  fid: number,
  vaultId: string,
  wrappers: KeyWrapper[],
): Promise<boolean> {
  await ensureVaultTables();
  const { rowCount } = await getDb().query(
    `INSERT INTO vault_keys (fid, vault_id, wrappers) VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (fid) DO NOTHING`,
    [fid, vaultId, JSON.stringify(wrappers)],
  );
  return (rowCount ?? 0) > 0;
}

/** Replaces the wrappers (to add or remove a passkey) on the same vault. */
export async function updateWrappers(
  fid: number,
  vaultId: string,
  wrappers: KeyWrapper[],
): Promise<boolean> {
  await ensureVaultTables();
  const { rowCount } = await getDb().query(
    `UPDATE vault_keys SET wrappers = $3::jsonb, updated_at = NOW() WHERE fid = $1 AND vault_id = $2`,
    [fid, vaultId, JSON.stringify(wrappers)],
  );
  return (rowCount ?? 0) > 0;
}

export async function listItems(
  fid: number,
  since?: string,
  kind?: EncryptedItem["kind"],
): Promise<EncryptedItem[]> {
  await ensureVaultTables();
  const { rows } = await getDb().query(
    `SELECT item_id, kind, iv, ciphertext, deleted, updated_at FROM vault_items
     WHERE fid = $1 AND ($2::timestamptz IS NULL OR updated_at > $2::timestamptz)
       AND ($3::text IS NULL OR kind = $3::text)
     ORDER BY updated_at DESC`,
    [fid, since ?? null, kind ?? null],
  );
  return rows.map((row) => ({
    id: row.item_id,
    kind: row.kind,
    iv: row.iv,
    ciphertext: row.ciphertext,
    updatedAt: toIso(row.updated_at),
    ...(row.deleted ? { deleted: true } : {}),
  }));
}

export async function countLiveItems(fid: number): Promise<number> {
  await ensureVaultTables();
  const { rows } = await getDb().query(
    "SELECT COUNT(*)::int AS n FROM vault_items WHERE fid = $1 AND NOT deleted",
    [fid],
  );
  return rows[0]?.n ?? 0;
}

/**
 * Upserts items. A write only lands if it is at least as new as what is
 * stored, so an old device can't overwrite a newer edit. Returns the ids
 * that were not applied because a newer version exists.
 */
export async function upsertItems(
  fid: number,
  items: EncryptedItem[],
): Promise<string[]> {
  await ensureVaultTables();
  const stale: string[] = [];
  for (const item of items) {
    const { rowCount } = await getDb().query(
      `INSERT INTO vault_items (fid, item_id, kind, iv, ciphertext, deleted, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (fid, item_id) DO UPDATE SET
         kind = EXCLUDED.kind, iv = EXCLUDED.iv, ciphertext = EXCLUDED.ciphertext,
         deleted = EXCLUDED.deleted, updated_at = EXCLUDED.updated_at
       WHERE vault_items.updated_at <= EXCLUDED.updated_at`,
      [
        fid,
        item.id,
        item.kind,
        item.iv,
        item.ciphertext,
        item.deleted === true,
        item.updatedAt,
      ],
    );
    if (!rowCount) stale.push(item.id);
  }
  return stale;
}

/** Deletes the vault and every item. The data cannot be recovered afterwards. */
export async function resetVault(fid: number): Promise<void> {
  await ensureVaultTables();
  await getDb().query("DELETE FROM vault_items WHERE fid = $1", [fid]);
  await getDb().query("DELETE FROM vault_keys WHERE fid = $1", [fid]);
}
