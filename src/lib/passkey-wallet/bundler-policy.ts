/**
 * Which bundler calls /api/wallet/bundler will forward. Pure, so it is tested
 * directly (see __tests__/lib/passkey-wallet.test.ts).
 */

/** Methods that carry a user operation from a specific sender. */
const SENDER_METHODS = new Set([
  "eth_sendUserOperation",
  "eth_estimateUserOperationGas",
]);

/** Read-only methods that need no sender check. */
const READ_METHODS = new Set([
  "eth_getUserOperationReceipt",
  "eth_getUserOperationByHash",
  "eth_supportedEntryPoints",
  "eth_chainId",
  "pimlico_getUserOperationGasPrice",
]);

export type BundlerVerdict =
  | { ok: true; sends: boolean }
  | { ok: false; error: string };

export function checkBundlerRequest(
  body: unknown,
  walletAddress: string | null,
): BundlerVerdict {
  const request = body as { method?: unknown; params?: unknown } | null;
  if (!request || Array.isArray(body) || typeof request.method !== "string")
    return { ok: false, error: "Send one JSON-RPC request" };

  const { method } = request;
  if (request.params !== undefined && !Array.isArray(request.params))
    return { ok: false, error: "Invalid params" };

  if (READ_METHODS.has(method)) return { ok: true, sends: false };
  if (!SENDER_METHODS.has(method))
    return { ok: false, error: `Method ${method} is not allowed` };

  if (!walletAddress) return { ok: false, error: "Save your wallet first" };
  const userOp = (request.params as unknown[])?.[0] as { sender?: unknown } | undefined;
  if (
    typeof userOp?.sender !== "string" ||
    userOp.sender.toLowerCase() !== walletAddress.toLowerCase()
  ) {
    return { ok: false, error: "Only your own wallet can use this bundler" };
  }
  return { ok: true, sends: method === "eth_sendUserOperation" };
}
