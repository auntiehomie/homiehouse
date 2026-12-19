/**
 * Browser side of wallet linking. See src/lib/wallet-link/server.ts.
 */

import { ensureAuthHeaders, getAuthHeaders } from "@/lib/client-auth";

export interface LinkedWalletInfo {
  address: string;
  chainId: number;
  kind: string;
  createdAt: string;
}

/** The session is missing, expired, or older than the wallet-link scope. */
export class WalletLinkSessionError extends Error {
  constructor() {
    super("Sign in to HomieHouse again to link this wallet.");
    this.name = "WalletLinkSessionError";
  }
}

async function headers(scope: string): Promise<Record<string, string>> {
  const auth = getAuthHeaders(scope) ?? (await ensureAuthHeaders(scope));
  if (!auth) throw new WalletLinkSessionError();
  return {
    "Content-Type": "application/json",
    ...(auth as unknown as Record<string, string>),
  };
}

async function call<T>(
  method: string,
  url: string,
  scope: string,
  body?: unknown,
): Promise<T> {
  const response = await fetch(url, {
    method,
    cache: "no-store",
    headers: await headers(scope),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && !data?.error?.includes("signature"))
    throw new WalletLinkSessionError();
  if (response.status === 403) throw new WalletLinkSessionError();
  if (!response.ok)
    throw new Error(data?.error || `Wallet link failed (${response.status})`);
  return data as T;
}

export async function fetchLinkedWallets(): Promise<LinkedWalletInfo[]> {
  const data = await call<{ wallets: LinkedWalletInfo[] }>(
    "GET",
    "/api/wallet/link",
    "read:all",
  );
  return data.wallets ?? [];
}

/**
 * Ask the server for a challenge, have the wallet sign it, and send the
 * signature back. `signMessage` is the connected wallet's signer.
 */
export async function linkWallet(input: {
  address: string;
  chainId: number;
  signMessage: (message: string) => Promise<`0x${string}`>;
}): Promise<LinkedWalletInfo> {
  const challenge = await call<{ nonce: string; message: string }>(
    "POST",
    "/api/wallet/link/challenge",
    "write:wallet",
    { address: input.address, chainId: input.chainId },
  );
  const signature = await input.signMessage(challenge.message);
  const data = await call<{ wallet: LinkedWalletInfo }>(
    "POST",
    "/api/wallet/link",
    "write:wallet",
    { nonce: challenge.nonce, signature },
  );
  return data.wallet;
}

export async function unlinkWallet(address: string): Promise<void> {
  await call("DELETE", "/api/wallet/link", "write:wallet", { address });
}
