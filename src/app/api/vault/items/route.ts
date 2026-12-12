import { NextRequest, NextResponse } from "next/server";
import { verifyFarcasterSignerAuth } from "@/lib/auth";
import { AuthError } from "@/lib/errors";
import { rateLimit } from "@/lib/ratelimit";
import {
  VAULT_LIMITS,
  countLiveItems,
  getVault,
  parseItems,
  upsertItems,
} from "@/lib/vault/server";

/**
 * PUT { vaultId, items: EncryptedItem[] } → { ok, stale: string[] }
 *
 * Items are ciphertext produced in the browser. Deletes are sent as
 * tombstones ({ id, kind, updatedAt, deleted: true }) so other devices learn
 * about them. Writes older than what is stored are skipped and listed in
 * `stale` so the client can refetch.
 */

const noStore = { "Cache-Control": "private, no-store" };

export async function PUT(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, "write:vault");
    const { success } = await rateLimit(`vault:items:${fid}`, 600, 3600);
    if (!success) {
      return NextResponse.json(
        { ok: false, error: "Too many saves. Try again later." },
        { status: 429, headers: noStore },
      );
    }

    const body = await req.json().catch(() => null);
    const items = parseItems(body?.items);
    if (!items) {
      return NextResponse.json(
        { ok: false, error: `Send 1-${VAULT_LIMITS.maxBatch} encrypted items` },
        { status: 400, headers: noStore },
      );
    }

    const vault = await getVault(fid);
    if (!vault || vault.vaultId !== body?.vaultId) {
      return NextResponse.json(
        { ok: false, error: "Vault not found" },
        { status: 404, headers: noStore },
      );
    }

    const adding = items.filter((item) => !item.deleted).length;
    if (
      adding &&
      (await countLiveItems(fid)) + adding > VAULT_LIMITS.maxItems
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: `Your vault holds up to ${VAULT_LIMITS.maxItems} items.`,
        },
        { status: 413, headers: noStore },
      );
    }

    const stale = await upsertItems(fid, items);
    return NextResponse.json({ ok: true, stale }, { headers: noStore });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status, headers: noStore },
      );
    }
    console.error("[vault/items]", error);
    return NextResponse.json(
      { ok: false, error: "Vault error" },
      { status: 500, headers: noStore },
    );
  }
}
