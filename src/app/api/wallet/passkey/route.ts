import { NextRequest, NextResponse } from "next/server";
import { verifyFarcasterSignerAuth } from "@/lib/auth";
import { AuthError } from "@/lib/errors";
import { rateLimit } from "@/lib/ratelimit";
import {
  computeWalletAddress,
  forgetWallet,
  getWallet,
  parseNewWallet,
  parsePasskeyUpdate,
  saveWallet,
  updatePasskey,
  walletUsesPasskey,
} from "@/lib/passkey-wallet/server";

/**
 * The signed-in person's HomieHouse passkey wallet (Base Sepolia preview).
 * Only public data is stored: addresses and the passkey's public key.
 *
 * GET    → { wallet: PasskeyWalletRecord | null }
 * POST   { address, credentialId, publicKey, recoveryAddress }
 *        → save a new wallet; the address is recomputed from its owners
 * PATCH  { credentialId, publicKey }
 *        → after recovery, point to the new passkey; checked on-chain
 * DELETE → forget the wallet here (it keeps working on-chain)
 */

const noStore = { "Cache-Control": "private, no-store" };

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: noStore });
}

function fail(error: unknown) {
  if (error instanceof AuthError) {
    return json({ ok: false, error: error.message }, error.status);
  }
  console.error("[wallet/passkey]", error);
  return json({ ok: false, error: "Wallet error" }, 500);
}

async function limited(fid: number, action: string, max: number) {
  const { success } = await rateLimit(`passkey-wallet:${action}:${fid}`, max, 3600);
  return success
    ? null
    : json({ ok: false, error: "Too many requests. Try again later." }, 429);
}

export async function GET(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, "read:all");
    const tooMany = await limited(fid, "read", 600);
    if (tooMany) return tooMany;
    return json({ ok: true, wallet: await getWallet(fid) });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, "write:wallet");
    const tooMany = await limited(fid, "write", 20);
    if (tooMany) return tooMany;

    const input = parseNewWallet(await req.json().catch(() => null));
    if (!input) return json({ ok: false, error: "Wallet details are missing" }, 400);

    const expected = await computeWalletAddress(input);
    if (expected.toLowerCase() !== input.address.toLowerCase()) {
      return json(
        { ok: false, error: "That address doesn't match this passkey and recovery key." },
        400,
      );
    }

    const wallet = await saveWallet(fid, input);
    if (!wallet) {
      return json(
        { ok: false, error: "You already have a HomieHouse wallet on this network." },
        409,
      );
    }
    return json({ ok: true, wallet }, 201);
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, "write:wallet");
    const tooMany = await limited(fid, "write", 20);
    if (tooMany) return tooMany;

    const update = parsePasskeyUpdate(await req.json().catch(() => null));
    if (!update) return json({ ok: false, error: "Passkey details are missing" }, 400);

    const current = await getWallet(fid);
    if (!current) return json({ ok: false, error: "No wallet to update" }, 404);

    // Only accept the new passkey once the wallet itself uses it.
    if (!(await walletUsesPasskey(current.address, update.publicKey))) {
      return json(
        { ok: false, error: "The wallet doesn't use this passkey yet. Finish recovery first." },
        409,
      );
    }
    return json({ ok: true, wallet: await updatePasskey(fid, update) });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, "write:wallet");
    const tooMany = await limited(fid, "write", 20);
    if (tooMany) return tooMany;
    const removed = await forgetWallet(fid);
    return removed ? json({ ok: true }) : json({ ok: false, error: "No wallet saved" }, 404);
  } catch (error) {
    return fail(error);
  }
}
