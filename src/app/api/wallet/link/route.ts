import { NextRequest, NextResponse } from "next/server";
import { verifyFarcasterSignerAuth } from "@/lib/auth";
import { AuthError } from "@/lib/errors";
import { rateLimit } from "@/lib/ratelimit";
import {
  consumeChallenge,
  isNonce,
  isSignature,
  linkWallet,
  listLinkedWallets,
  normalizeAddress,
  unlinkWallet,
  verifyWalletSignature,
} from "@/lib/wallet-link/server";

/**
 * Embedded wallets linked to the signed-in HomieHouse account.
 *
 * GET    → { wallets }
 * POST   { nonce, signature } → link the address from that challenge
 *        (get one from POST /api/wallet/link/challenge first)
 * DELETE { address }          → unlink one of your own wallets
 *
 * A link proves control of an address. It grants no posting authority and
 * no server-side access to funds.
 */

const noStore = { "Cache-Control": "private, no-store" };

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: noStore });
}

function fail(error: unknown) {
  if (error instanceof AuthError) {
    return json({ ok: false, error: error.message }, error.status);
  }
  console.error("[wallet-link]", error);
  return json({ ok: false, error: "Wallet link error" }, 500);
}

async function limited(fid: number, action: string, max: number) {
  const { success } = await rateLimit(`wallet-link:${action}:${fid}`, max, 3600);
  return success
    ? null
    : json({ ok: false, error: "Too many requests. Try again later." }, 429);
}

export async function GET(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, "read:all");
    const tooMany = await limited(fid, "read", 300);
    if (tooMany) return tooMany;
    return json({ ok: true, wallets: await listLinkedWallets(fid) });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, "write:wallet");
    const tooMany = await limited(fid, "link", 20);
    if (tooMany) return tooMany;

    const body = await req.json().catch(() => null);
    if (!isNonce(body?.nonce) || !isSignature(body?.signature)) {
      return json({ ok: false, error: "A nonce and signature are required" }, 400);
    }

    // Consumed before checking, so a nonce can never be tried twice.
    const challenge = await consumeChallenge(fid, body.nonce);
    if (!challenge) {
      return json(
        { ok: false, error: "This link request expired. Start again." },
        410,
      );
    }

    const valid = await verifyWalletSignature({
      address: challenge.address,
      chainId: challenge.chainId,
      message: challenge.message,
      signature: body.signature,
    });
    if (!valid) {
      return json(
        { ok: false, error: "The signature does not match this wallet." },
        401,
      );
    }

    const result = await linkWallet({
      fid,
      address: challenge.address,
      chainId: challenge.chainId,
      kind: "zerodev-passkey",
    });
    switch (result.status) {
      case "linked":
        return json({ ok: true, wallet: result.wallet }, 201);
      case "already-linked":
        return json({ ok: true, wallet: result.wallet });
      case "taken":
        return json(
          {
            ok: false,
            error: "This wallet is already linked to another HomieHouse account.",
          },
          409,
        );
      case "limit":
        return json(
          {
            ok: false,
            error: "You have linked the most wallets allowed. Unlink one first.",
          },
          409,
        );
    }
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, "write:wallet");
    const tooMany = await limited(fid, "link", 20);
    if (tooMany) return tooMany;
    const body = await req.json().catch(() => null);
    const address = normalizeAddress(body?.address);
    if (!address) return json({ ok: false, error: "An address is required" }, 400);
    const removed = await unlinkWallet(fid, address);
    return removed
      ? json({ ok: true })
      : json({ ok: false, error: "That wallet is not linked to your account" }, 404);
  } catch (error) {
    return fail(error);
  }
}
