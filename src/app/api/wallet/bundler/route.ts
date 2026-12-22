import { NextRequest, NextResponse } from "next/server";
import { verifyFarcasterSignerAuth } from "@/lib/auth";
import { AuthError } from "@/lib/errors";
import { rateLimit } from "@/lib/ratelimit";
import { getWallet } from "@/lib/passkey-wallet/server";
import { checkBundlerRequest } from "@/lib/passkey-wallet/bundler-policy";

/**
 * POST /api/wallet/bundler — a narrow JSON-RPC proxy to the ERC-4337 bundler.
 *
 * The bundler URL can hold an API key, so it stays on the server
 * (PASSKEY_WALLET_BUNDLER_URL). Only the methods a passkey wallet needs are
 * allowed, and operations must come from the caller's own saved wallet, so
 * nobody can use HomieHouse's bundler for other accounts. The bundler only
 * relays: every operation is signed in the browser by the wallet's owner.
 */

const noStore = { "Cache-Control": "private, no-store" };

function rpcError(id: unknown, message: string, status: number) {
  return NextResponse.json(
    { jsonrpc: "2.0", id: id ?? null, error: { code: -32000, message } },
    { status, headers: noStore },
  );
}

export async function POST(req: NextRequest) {
  let id: unknown = null;
  try {
    const fid = await verifyFarcasterSignerAuth(req, "write:wallet");
    const upstream = process.env.PASSKEY_WALLET_BUNDLER_URL?.trim();
    if (!upstream) return rpcError(null, "The wallet bundler isn't configured", 503);

    const body = await req.json().catch(() => null);
    id = body?.id;
    const wallet = await getWallet(fid);
    const verdict = checkBundlerRequest(body, wallet?.address ?? null);
    if (!verdict.ok) return rpcError(id, verdict.error, 400);

    const bucket = verdict.sends ? "send" : "read";
    const { success } = await rateLimit(
      `passkey-wallet:bundler:${bucket}:${fid}`,
      verdict.sends ? 30 : 900,
      3600,
    );
    if (!success) return rpcError(id, "Too many requests. Try again later.", 429);

    const response = await fetch(upstream, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: body.id ?? 1,
        method: body.method,
        params: body.params ?? [],
      }),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    const text = await response.text();
    return new NextResponse(text, {
      status: response.ok ? 200 : 502,
      headers: { ...noStore, "content-type": "application/json" },
    });
  } catch (error) {
    if (error instanceof AuthError) return rpcError(id, error.message, error.status);
    console.error("[wallet/bundler]", error);
    return rpcError(id, "Bundler request failed", 502);
  }
}
