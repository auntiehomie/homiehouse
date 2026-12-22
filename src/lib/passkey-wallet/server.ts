/**
 * Server side of the HomieHouse passkey wallet. It stores public data only:
 * the wallet address, the passkey's public key and credential id, and the
 * recovery key's address. Nothing here can sign for a wallet.
 */

import { createPublicClient, http, type Address, type Hex } from "viem";
import { toWebAuthnAccount } from "viem/account-abstraction";
import { getDb } from "@/lib/db";
import {
  ENTRY_POINT,
  SAFE_VERSION,
  SAFE_WEBAUTHN_SHARED_SIGNER,
  WALLET_CHAIN,
  checksum,
  isCredentialId,
  isP256PublicKey,
  safeWebAuthnSharedSignerAbi,
  splitPublicKey,
  type PasskeyWalletRecord,
} from "./shared";

const CREATE_SQL = `
  CREATE TABLE IF NOT EXISTS passkey_wallets (
    fid                    BIGINT      NOT NULL,
    chain_id               INTEGER     NOT NULL,
    address                TEXT        NOT NULL,
    credential_id          TEXT        NOT NULL,
    public_key             TEXT        NOT NULL,
    initial_credential_id  TEXT        NOT NULL,
    initial_public_key     TEXT        NOT NULL,
    recovery_address       TEXT        NOT NULL,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (fid, chain_id)
  );
`;

let ensured: Promise<void> | null = null;
export function ensurePasskeyWalletTable(): Promise<void> {
  ensured ??= getDb()
    .query(CREATE_SQL)
    .then(() => undefined)
    .catch((error) => {
      ensured = null;
      throw error;
    });
  return ensured;
}

function publicClient() {
  return createPublicClient({ chain: WALLET_CHAIN, transport: http() });
}

// ─── Validation (pure, tested) ───────────────────────────────────────────────

export interface NewWalletInput {
  address: Address;
  credentialId: string;
  publicKey: Hex;
  recoveryAddress: Address;
}

export function parseNewWallet(body: unknown): NewWalletInput | null {
  const input = body as Record<string, unknown> | null;
  const address = checksum(input?.address);
  const recoveryAddress = checksum(input?.recoveryAddress);
  if (
    !address ||
    !recoveryAddress ||
    !isCredentialId(input?.credentialId) ||
    !isP256PublicKey(input?.publicKey)
  )
    return null;
  return {
    address,
    recoveryAddress,
    credentialId: input.credentialId,
    publicKey: input.publicKey.toLowerCase() as Hex,
  };
}

export function parsePasskeyUpdate(
  body: unknown,
): { credentialId: string; publicKey: Hex } | null {
  const input = body as Record<string, unknown> | null;
  if (!isCredentialId(input?.credentialId) || !isP256PublicKey(input?.publicKey))
    return null;
  return {
    credentialId: input.credentialId,
    publicKey: input.publicKey.toLowerCase() as Hex,
  };
}

// ─── Checks against the chain ────────────────────────────────────────────────

/**
 * The wallet address a passkey and recovery key produce. Recomputed here so
 * a stored record always matches the owners it claims.
 */
export async function computeWalletAddress(input: {
  credentialId: string;
  publicKey: Hex;
  recoveryAddress: Address;
}): Promise<Address> {
  // Loaded on demand: permissionless ships ESM only.
  const { toSafeSmartAccount } = await import("permissionless/accounts");
  const account = await toSafeSmartAccount({
    client: publicClient(),
    owners: [
      toWebAuthnAccount({
        credential: { id: input.credentialId, publicKey: input.publicKey },
      }),
      { address: input.recoveryAddress, type: "json-rpc" },
    ],
    threshold: 1n,
    version: SAFE_VERSION,
    entryPoint: ENTRY_POINT,
  });
  return account.address;
}

/** True when the deployed wallet's shared signer is set to this passkey. */
export async function walletUsesPasskey(
  address: Address,
  publicKey: Hex,
): Promise<boolean> {
  const { x, y } = splitPublicKey(publicKey);
  try {
    const signer = await publicClient().readContract({
      address: SAFE_WEBAUTHN_SHARED_SIGNER,
      abi: safeWebAuthnSharedSignerAbi,
      functionName: "getConfiguration",
      args: [address],
    });
    return signer.x === x && signer.y === y;
  } catch (error) {
    console.warn("[passkey-wallet] could not read signer", error);
    return false;
  }
}

// ─── Storage ─────────────────────────────────────────────────────────────────

function toRecord(row: Record<string, unknown>): PasskeyWalletRecord {
  return {
    address: checksum(row.address) as Address,
    chainId: Number(row.chain_id),
    credentialId: String(row.credential_id),
    publicKey: String(row.public_key) as Hex,
    initialCredentialId: String(row.initial_credential_id),
    initialPublicKey: String(row.initial_public_key) as Hex,
    recoveryAddress: checksum(row.recovery_address) as Address,
    createdAt: new Date(row.created_at as string).toISOString(),
    updatedAt: new Date(row.updated_at as string).toISOString(),
  };
}

export async function getWallet(fid: number): Promise<PasskeyWalletRecord | null> {
  await ensurePasskeyWalletTable();
  const { rows } = await getDb().query(
    `SELECT * FROM passkey_wallets WHERE fid = $1 AND chain_id = $2`,
    [fid, WALLET_CHAIN.id],
  );
  return rows[0] ? toRecord(rows[0]) : null;
}

/** Saves a new wallet. Returns null if this account already has one. */
export async function saveWallet(
  fid: number,
  input: NewWalletInput,
): Promise<PasskeyWalletRecord | null> {
  await ensurePasskeyWalletTable();
  const { rows } = await getDb().query(
    `INSERT INTO passkey_wallets
       (fid, chain_id, address, credential_id, public_key,
        initial_credential_id, initial_public_key, recovery_address)
     VALUES ($1, $2, $3, $4, $5, $4, $5, $6)
     ON CONFLICT (fid, chain_id) DO NOTHING
     RETURNING *`,
    [
      fid,
      WALLET_CHAIN.id,
      input.address.toLowerCase(),
      input.credentialId,
      input.publicKey,
      input.recoveryAddress.toLowerCase(),
    ],
  );
  return rows[0] ? toRecord(rows[0]) : null;
}

/** Points the record at the passkey the wallet now uses, after recovery. */
export async function updatePasskey(
  fid: number,
  update: { credentialId: string; publicKey: Hex },
): Promise<PasskeyWalletRecord | null> {
  await ensurePasskeyWalletTable();
  const { rows } = await getDb().query(
    `UPDATE passkey_wallets
        SET credential_id = $3, public_key = $4, updated_at = NOW()
      WHERE fid = $1 AND chain_id = $2
      RETURNING *`,
    [fid, WALLET_CHAIN.id, update.credentialId, update.publicKey],
  );
  return rows[0] ? toRecord(rows[0]) : null;
}

/**
 * Forgets the wallet in HomieHouse. The wallet itself keeps existing on-chain
 * and stays usable with its passkey or recovery code.
 */
export async function forgetWallet(fid: number): Promise<boolean> {
  await ensurePasskeyWalletTable();
  const { rowCount } = await getDb().query(
    `DELETE FROM passkey_wallets WHERE fid = $1 AND chain_id = $2`,
    [fid, WALLET_CHAIN.id],
  );
  return (rowCount ?? 0) > 0;
}
