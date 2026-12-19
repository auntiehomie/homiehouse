import { NextRequest, NextResponse } from "next/server";
import { verifyFarcasterSignerAuth } from "@/lib/auth";
import { AuthError } from "@/lib/errors";
import { getHomieHouseAuthDomain } from "@/lib/hypersnap-protocol-auth";
import { rateLimit } from "@/lib/ratelimit";
import {
  createChallenge,
  isSupportedChain,
  normalizeAddress,
} from "@/lib/wallet-link/server";

/**
 * POST /api/wallet/link/challenge  { address, chainId }
 *   → { ok, nonce, message, expiresAt }
 *
 * Step 1 of linking an embedded wallet: a one-time message for the wallet
 * to sign. The account comes from the session, never from the body.
 */

const noStore = { "Cache-Control": "private, no-store" };

export async function POST(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, "write:wallet");
    const { success } = await rateLimit(`wallet-link:challenge:${fid}`, 20, 3600);
    if (!success) {
      return NextResponse.json(
        { ok: false, error: "Too many requests. Try again later." },
        { status: 429, headers: noStore },
      );
    }

    const body = await req.json().catch(() => null);
    const address = normalizeAddress(body?.address);
    if (!address || !isSupportedChain(body?.chainId)) {
      return NextResponse.json(
        {
          ok: false,
          error: "A wallet address on a supported test network is required",
        },
        { status: 400, headers: noStore },
      );
    }

    const challenge = await createChallenge({
      fid,
      address,
      chainId: body.chainId,
      domain: getHomieHouseAuthDomain(req.nextUrl.host),
    });
    return NextResponse.json({ ok: true, ...challenge }, { headers: noStore });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status, headers: noStore },
      );
    }
    console.error("[wallet-link/challenge]", error);
    return NextResponse.json(
      { ok: false, error: "Could not start wallet linking" },
      { status: 500, headers: noStore },
    );
  }
}
