/**
 * Browser side of the HomieHouse passkey wallet. Every signature happens here,
 * with the person's passkey or recovery key. See ./shared.ts for the design.
 */

import {
  createPublicClient,
  custom,
  encodeFunctionData,
  http,
  type Address,
  type Hex,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import {
  createBundlerClient,
  createWebAuthnCredential,
  toWebAuthnAccount,
} from "viem/account-abstraction";
import { toSafeSmartAccount } from "permissionless/accounts";
import { ensureAuthHeaders, getAuthHeaders } from "@/lib/client-auth";
import {
  ENTRY_POINT,
  SAFE_P256_VERIFIER,
  SAFE_VERSION,
  SAFE_WEBAUTHN_SHARED_SIGNER,
  WALLET_CHAIN,
  encodeWalletRecoveryCode,
  parseWalletRecoveryCode,
  safe4337ExecuteAbi,
  safeWebAuthnSharedSignerAbi,
  splitPublicKey,
  type PasskeyWalletRecord,
} from "./shared";

export class WalletSessionError extends Error {
  constructor() {
    super("Sign in to HomieHouse again to use your wallet.");
    this.name = "WalletSessionError";
  }
}

/**
 * The passkey's relying party. Passkeys only work on the site they were made
 * for, so production must pin this to homiehouse.app before launch.
 */
function rpId(): string {
  return (
    process.env.NEXT_PUBLIC_PASSKEY_RP_ID?.trim() || window.location.hostname
  );
}

export const publicClient = createPublicClient({
  chain: WALLET_CHAIN,
  transport: http(),
});

async function authHeaders(scope: string): Promise<Record<string, string>> {
  const auth = getAuthHeaders(scope) ?? (await ensureAuthHeaders(scope));
  if (!auth) throw new WalletSessionError();
  return {
    "Content-Type": "application/json",
    ...(auth as unknown as Record<string, string>),
  };
}

/** JSON-RPC through HomieHouse's bundler proxy, with the session attached. */
const bundlerTransport = custom({
  async request({ method, params }) {
    const response = await fetch("/api/wallet/bundler", {
      method: "POST",
      cache: "no-store",
      headers: await authHeaders("write:wallet"),
      body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
    });
    if (response.status === 401 || response.status === 403)
      throw new WalletSessionError();
    const data = await response.json().catch(() => null);
    if (data?.error) throw new Error(data.error.message || "Bundler error");
    if (!response.ok) throw new Error(`Bundler error (${response.status})`);
    return data?.result;
  },
});

const bundlerClient = createBundlerClient({
  client: publicClient,
  transport: bundlerTransport,
  userOperation: {
    async estimateFeesPerGas() {
      // Pimlico-style bundlers set a minimum; use it when offered.
      try {
        const prices = (await bundlerTransport({}).request({
          method: "pimlico_getUserOperationGasPrice",
        } as never)) as { fast: { maxFeePerGas: Hex; maxPriorityFeePerGas: Hex } };
        return {
          maxFeePerGas: BigInt(prices.fast.maxFeePerGas),
          maxPriorityFeePerGas: BigInt(prices.fast.maxPriorityFeePerGas),
        };
      } catch {
        return publicClient.estimateFeesPerGas();
      }
    },
  },
});

// ─── Server record ───────────────────────────────────────────────────────────

async function api<T>(method: string, body?: unknown): Promise<T> {
  const response = await fetch("/api/wallet/passkey", {
    method,
    cache: "no-store",
    headers: await authHeaders(method === "GET" ? "read:all" : "write:wallet"),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 401 || response.status === 403)
    throw new WalletSessionError();
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `Wallet request failed (${response.status})`);
  return data as T;
}

export async function fetchWallet(): Promise<PasskeyWalletRecord | null> {
  const data = await api<{ wallet: PasskeyWalletRecord | null }>("GET");
  return data.wallet;
}

// ─── Account ─────────────────────────────────────────────────────────────────

function passkeyOwner(credentialId: string, publicKey: Hex) {
  return toWebAuthnAccount({
    credential: { id: credentialId, publicKey },
    rpId: rpId(),
  });
}

/**
 * The Safe as seen by its current passkey. The recovery key is listed as an
 * owner by address only, so only the passkey is asked to sign.
 */
async function walletAccount(record: PasskeyWalletRecord) {
  return toSafeSmartAccount({
    client: publicClient,
    owners: [
      passkeyOwner(record.credentialId, record.publicKey),
      { address: record.recoveryAddress, type: "json-rpc" },
    ],
    threshold: 1n,
    version: SAFE_VERSION,
    entryPoint: ENTRY_POINT,
    address: record.address,
  });
}

export interface NewWallet {
  address: Address;
  credentialId: string;
  publicKey: Hex;
  recoveryAddress: Address;
  /** Shown once. HomieHouse never receives it. */
  recoveryCode: string;
}

/** Makes a passkey and a recovery key and works out the wallet address. */
export async function createPasskeyWallet(label: string): Promise<NewWallet> {
  const credential = await createWebAuthnCredential({
    name: label,
    rp: { id: rpId(), name: "HomieHouse" },
  });
  const recoveryKey = generatePrivateKey();
  const recoveryAddress = privateKeyToAccount(recoveryKey).address;
  const account = await toSafeSmartAccount({
    client: publicClient,
    owners: [
      passkeyOwner(credential.id, credential.publicKey),
      { address: recoveryAddress, type: "json-rpc" },
    ],
    threshold: 1n,
    version: SAFE_VERSION,
    entryPoint: ENTRY_POINT,
  });
  return {
    address: account.address,
    credentialId: credential.id,
    publicKey: credential.publicKey,
    recoveryAddress,
    recoveryCode: encodeWalletRecoveryCode(recoveryKey),
  };
}

/** Saves the wallet's public details once the recovery code is safe. */
export async function saveWallet(wallet: NewWallet): Promise<PasskeyWalletRecord> {
  const { address, credentialId, publicKey, recoveryAddress } = wallet;
  const data = await api<{ wallet: PasskeyWalletRecord }>("POST", {
    address,
    credentialId,
    publicKey,
    recoveryAddress,
  });
  return data.wallet;
}

export async function forgetWallet(): Promise<void> {
  await api("DELETE");
}

export async function getBalance(address: Address): Promise<bigint> {
  return publicClient.getBalance({ address });
}

/**
 * Sends test ETH. The passkey signs; the first send also creates the wallet
 * on-chain, paid from its own balance.
 */
export async function sendEth(
  record: PasskeyWalletRecord,
  to: Address,
  value: bigint,
): Promise<Hex> {
  const account = await walletAccount(record);
  const hash = await bundlerClient.sendUserOperation({
    account,
    calls: [{ to, value }],
  });
  const receipt = await bundlerClient.waitForUserOperationReceipt({ hash });
  if (!receipt.success) throw new Error("The transaction was rejected on-chain.");
  return receipt.receipt.transactionHash;
}

/**
 * Lost passkey: the recovery key sets a new passkey on the wallet.
 * Returns the new passkey so the record can be updated.
 */
export async function recoverWithCode(
  record: PasskeyWalletRecord,
  code: string,
  label: string,
): Promise<{ credentialId: string; publicKey: Hex; transactionHash: Hex }> {
  const key = parseWalletRecoveryCode(code);
  if (!key) throw new Error("That recovery code isn't valid. Check each group.");
  const recovery = privateKeyToAccount(key);
  if (recovery.address.toLowerCase() !== record.recoveryAddress.toLowerCase())
    throw new Error("That recovery code belongs to a different wallet.");

  const credential = await createWebAuthnCredential({
    name: label,
    rp: { id: rpId(), name: "HomieHouse" },
  });
  const { x, y } = splitPublicKey(credential.publicKey);

  // If the wallet was never used, it is created first with its original owners.
  const original = await toSafeSmartAccount({
    client: publicClient,
    owners: [
      passkeyOwner(record.initialCredentialId, record.initialPublicKey),
      { address: record.recoveryAddress, type: "json-rpc" },
    ],
    threshold: 1n,
    version: SAFE_VERSION,
    entryPoint: ENTRY_POINT,
  });
  const signer = await toSafeSmartAccount({
    client: publicClient,
    owners: [recovery],
    threshold: 1n,
    version: SAFE_VERSION,
    entryPoint: ENTRY_POINT,
    address: record.address,
  });
  const account = { ...signer, getFactoryArgs: original.getFactoryArgs };

  // The shared signer keeps each wallet's passkey in the wallet's own storage,
  // so the wallet delegate-calls `configure` to replace it.
  const callData = encodeFunctionData({
    abi: safe4337ExecuteAbi,
    functionName: "executeUserOpWithErrorString",
    args: [
      SAFE_WEBAUTHN_SHARED_SIGNER,
      0n,
      encodeFunctionData({
        abi: safeWebAuthnSharedSignerAbi,
        functionName: "configure",
        args: [{ x, y, verifiers: BigInt(SAFE_P256_VERIFIER) }],
      }),
      1,
    ],
  });

  const hash = await bundlerClient.sendUserOperation({ account, callData });
  const receipt = await bundlerClient.waitForUserOperationReceipt({ hash });
  if (!receipt.success) throw new Error("Recovery was rejected on-chain.");

  await api("PATCH", { credentialId: credential.id, publicKey: credential.publicKey });
  return {
    credentialId: credential.id,
    publicKey: credential.publicKey,
    transactionHash: receipt.receipt.transactionHash,
  };
}
