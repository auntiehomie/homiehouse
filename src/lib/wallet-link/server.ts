/**
 * Binds an embedded (ZeroDev passkey) wallet address to a HomieHouse account.
 *
 * Flow:
 * 1. A signed-in user asks for a challenge for one address on one chain.
 *    The server stores a single-use nonce tied to their session FID.
 * 2. The wallet signs the exact message the server returned.
 * 3. The server consumes the nonce, checks the signature on-chain-aware
 *    (EOA, ERC-1271 and ERC-6492 smart accounts) and stores the link.
 *
 * The FID always comes from the verified session, never from the request
 * body, and an address can belong to only one HomieHouse account.
 *
 * Linking gives the wallet no Hypersnap posting authority and gives the
 * server no ability to move funds. Nothing secret is stored here.
 */

import {
  createPublicClient,
  getAddress,
  http,
  isAddress,
  isHex,
  verifyMessage,
} from "viem";
import { baseSepolia } from "viem/chains";
import { getDb } from "@/lib/db";

/** Chains a wallet may be linked on. Testnet only until the production gate. */
export const WALLET_LINK_CHAINS = {
  [baseSepolia.id]: baseSepolia,
} as const;

export const WALLET_LINK_LIMITS = {
  /** How long a challenge can be signed for. */
  challengeTtlSeconds: 5 * 60,
  /** Wallets one account may link. */
  maxWalletsPerFid: 5,
  /** Hex characters in a signature (smart-account signatures can be long). */
  maxSignatureChars: 20_000,
};

export type WalletKind = "zerodev-passkey";

export interface LinkedWallet {
  address: string;
  chainId: number;
  kind: WalletKind;
  createdAt: string;
}

const CREATE_CHALLENGES_SQL = `
  CREATE TABLE IF NOT EXISTS wallet_link_challenges (
    nonce       TEXT PRIMARY KEY,
    fid         BIGINT      NOT NULL,
    address     TEXT        NOT NULL,
    chain_id    INTEGER     NOT NULL,
    message     TEXT        NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL
  );
`;

const CREATE_WALLETS_SQL = `
  CREATE TABLE IF NOT EXISTS linked_wallets (
    address     TEXT PRIMARY KEY,
    fid         BIGINT      NOT NULL,
    chain_id    INTEGER     NOT NULL,
    kind        TEXT        NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`;

const CREATE_WALLETS_INDEX_SQL = `
  CREATE INDEX IF NOT EXISTS linked_wallets_fid_idx ON linked_wallets (fid);
`;

let ensured: Promise<void> | null = null;
export function ensureWalletLinkTables(): Promise<void> {
  ensured ??= getDb()
    .query(CREATE_CHALLENGES_SQL)
    .then(() => getDb().query(CREATE_WALLETS_SQL))
    .then(() => getDb().query(CREATE_WALLETS_INDEX_SQL))
    .then(() => undefined)
    .catch((error) => {
      ensured = null;
      throw error;
    });
  return ensured;
}

// ─── Pure helpers (tested) ───────────────────────────────────────────────────

export function isSupportedChain(chainId: unknown): chainId is number {
  return (
    typeof chainId === "number" &&
    Number.isInteger(chainId) &&
    Object.prototype.hasOwnProperty.call(WALLET_LINK_CHAINS, chainId)
  );
}

/** Checksummed address, or null when the input is not an address. */
export function normalizeAddress(input: unknown): `0x${string}` | null {
  if (typeof input !== "string" || !isAddress(input, { strict: false }))
    return null;
  return getAddress(input);
}

export function isSignature(input: unknown): input is `0x${string}` {
  return (
    typeof input === "string" &&
    input.length > 2 &&
    input.length <= WALLET_LINK_LIMITS.maxSignatureChars &&
    isHex(input, { strict: true })
  );
}

export function isNonce(input: unknown): input is string {
  return typeof input === "string" && /^[0-9a-f-]{36}$/.test(input);
}

/**
 * The text the wallet signs. It names the site, account, address, chain and
 * a one-time nonce, so a signature cannot be replayed elsewhere.
 */
export function buildWalletLinkMessage(input: {
  domain: string;
  fid: number;
  address: string;
  chainId: number;
  nonce: string;
  issuedAt: Date;
  expiresAt: Date;
}): string {
  return [
    `${input.domain} wants you to link this wallet to your HomieHouse account.`,
    "",
    "This only proves you control the wallet. It does not give HomieHouse",
    "access to your funds or let it post for you.",
    "",
    `Account FID: ${input.fid}`,
    `Wallet: ${input.address}`,
    `Chain ID: ${input.chainId}`,
    `Nonce: ${input.nonce}`,
    `Issued At: ${input.issuedAt.toISOString()}`,
    `Expires At: ${input.expiresAt.toISOString()}`,
  ].join("\n");
}

// ─── Signature check ─────────────────────────────────────────────────────────

/**
 * Works for plain EOAs, deployed smart accounts (ERC-1271) and counterfactual
 * ones (ERC-6492), which covers ZeroDev's 7702 and 4337 modes.
 */
export async function verifyWalletSignature(input: {
  address: `0x${string}`;
  chainId: number;
  message: string;
  signature: `0x${string}`;
}): Promise<boolean> {
  const chain =
    WALLET_LINK_CHAINS[input.chainId as keyof typeof WALLET_LINK_CHAINS];
  if (!chain) return false;
  // A plain EOA signature checks offline, without an RPC call.
  try {
    if (await verifyMessage(input)) return true;
  } catch {
    // Not a 65-byte ECDSA signature: fall through to the smart-account check.
  }
  const client = createPublicClient({ chain, transport: http() });
  try {
    return await client.verifyMessage({
      address: input.address,
      message: input.message,
      signature: input.signature,
    });
  } catch (error) {
    console.warn("[wallet-link] signature check failed", error);
    return false;
  }
}

// ─── Storage ─────────────────────────────────────────────────────────────────

export async function createChallenge(input: {
  fid: number;
  address: `0x${string}`;
  chainId: number;
  domain: string;
}): Promise<{ nonce: string; message: string; expiresAt: string }> {
  await ensureWalletLinkTables();
  const db = getDb();
  // Old challenges are useless; clear them on the way in.
  await db.query(`DELETE FROM wallet_link_challenges WHERE expires_at < NOW()`);

  const nonce = crypto.randomUUID();
  const issuedAt = new Date();
  const expiresAt = new Date(
    issuedAt.getTime() + WALLET_LINK_LIMITS.challengeTtlSeconds * 1000,
  );
  const message = buildWalletLinkMessage({
    domain: input.domain,
    fid: input.fid,
    address: input.address,
    chainId: input.chainId,
    nonce,
    issuedAt,
    expiresAt,
  });
  await db.query(
    `INSERT INTO wallet_link_challenges (nonce, fid, address, chain_id, message, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      nonce,
      input.fid,
      input.address.toLowerCase(),
      input.chainId,
      message,
      expiresAt,
    ],
  );
  return { nonce, message, expiresAt: expiresAt.toISOString() };
}

/** Removes and returns the challenge, so it can only be used once. */
export async function consumeChallenge(
  fid: number,
  nonce: string,
): Promise<{ address: `0x${string}`; chainId: number; message: string } | null> {
  await ensureWalletLinkTables();
  const { rows } = await getDb().query(
    `DELETE FROM wallet_link_challenges
      WHERE nonce = $1 AND fid = $2 AND expires_at > NOW()
      RETURNING address, chain_id, message`,
    [nonce, fid],
  );
  const row = rows[0];
  if (!row) return null;
  const address = normalizeAddress(row.address);
  if (!address) return null;
  return { address, chainId: Number(row.chain_id), message: String(row.message) };
}

function toLinkedWallet(row: Record<string, unknown>): LinkedWallet {
  return {
    address: getAddress(String(row.address)),
    chainId: Number(row.chain_id),
    kind: row.kind as WalletKind,
    createdAt: new Date(row.created_at as string).toISOString(),
  };
}

export async function listLinkedWallets(fid: number): Promise<LinkedWallet[]> {
  await ensureWalletLinkTables();
  const { rows } = await getDb().query(
    `SELECT address, chain_id, kind, created_at FROM linked_wallets
      WHERE fid = $1 ORDER BY created_at ASC`,
    [fid],
  );
  return rows.map(toLinkedWallet);
}

export type LinkResult =
  | { status: "linked"; wallet: LinkedWallet }
  | { status: "already-linked"; wallet: LinkedWallet }
  | { status: "taken" }
  | { status: "limit" };

export async function linkWallet(input: {
  fid: number;
  address: `0x${string}`;
  chainId: number;
  kind: WalletKind;
}): Promise<LinkResult> {
  await ensureWalletLinkTables();
  const db = getDb();
  const address = input.address.toLowerCase();

  const existing = await db.query(
    `SELECT address, fid, chain_id, kind, created_at FROM linked_wallets WHERE address = $1`,
    [address],
  );
  if (existing.rows[0]) {
    return Number(existing.rows[0].fid) === input.fid
      ? { status: "already-linked", wallet: toLinkedWallet(existing.rows[0]) }
      : { status: "taken" };
  }

  const count = await db.query(
    `SELECT COUNT(*)::int AS n FROM linked_wallets WHERE fid = $1`,
    [input.fid],
  );
  if (Number(count.rows[0]?.n ?? 0) >= WALLET_LINK_LIMITS.maxWalletsPerFid) {
    return { status: "limit" };
  }

  // The primary key stops two accounts claiming one address in a race.
  const inserted = await db.query(
    `INSERT INTO linked_wallets (address, fid, chain_id, kind)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (address) DO NOTHING
     RETURNING address, chain_id, kind, created_at`,
    [address, input.fid, input.chainId, input.kind],
  );
  if (!inserted.rows[0]) return { status: "taken" };
  return { status: "linked", wallet: toLinkedWallet(inserted.rows[0]) };
}

export async function unlinkWallet(
  fid: number,
  address: `0x${string}`,
): Promise<boolean> {
  await ensureWalletLinkTables();
  const { rowCount } = await getDb().query(
    `DELETE FROM linked_wallets WHERE fid = $1 AND address = $2`,
    [fid, address.toLowerCase()],
  );
  return (rowCount ?? 0) > 0;
}
