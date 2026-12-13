import { NextRequest, NextResponse } from "next/server";
import { verifyFarcasterSignerAuth } from "@/lib/auth";
import { AuthError } from "@/lib/errors";
import { rateLimit } from "@/lib/ratelimit";
import {
  VAULT_RESET_CONFIRMATION,
  createVault,
  getVault,
  listItems,
  parseWrappers,
  resetVault,
  updateWrappers,
} from "@/lib/vault/server";

/**
 * The encrypted vault: wrapped keys and ciphertext only.
 *
 * GET    → { vault: { vaultId, wrappers, createdAt } | null, items }
 *          ?since=ISO   only items changed after that time
 *          ?kind=note|draft   only items of that kind (compose reads drafts only)
 * POST   { vaultId, wrappers }  → create (409 if one exists)
 * PATCH  { vaultId, wrappers }  → replace wrappers, e.g. add a passkey
 * DELETE { confirm }            → erase the vault and every item
 */

const noStore = { "Cache-Control": "private, no-store" };

function fail(error: unknown) {
  if (error instanceof AuthError) {
    return NextResponse.json(
      { ok: false, error: error.message },
      { status: error.status, headers: noStore },
    );
  }
  console.error("[vault]", error);
  return NextResponse.json(
    { ok: false, error: "Vault error" },
    { status: 500, headers: noStore },
  );
}

async function limited(fid: number, action: string, max: number) {
  const { success } = await rateLimit(`vault:${action}:${fid}`, max, 3600);
  return success
    ? null
    : NextResponse.json(
        { ok: false, error: "Too many requests. Try again later." },
        { status: 429, headers: noStore },
      );
}

export async function GET(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, "read:all");
    const tooMany = await limited(fid, "read", 600);
    if (tooMany) return tooMany;
    const vault = await getVault(fid);
    const since = req.nextUrl.searchParams.get("since") ?? undefined;
    const kindParam = req.nextUrl.searchParams.get("kind");
    const kind =
      kindParam === "note" || kindParam === "draft" ? kindParam : undefined;
    const items = vault
      ? await listItems(
          fid,
          since && !Number.isNaN(Date.parse(since)) ? since : undefined,
          kind,
        )
      : [];
    return NextResponse.json({ ok: true, vault, items }, { headers: noStore });
  } catch (error) {
    return fail(error);
  }
}

async function readWrapperBody(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const vaultId = body?.vaultId;
  const wrappers = parseWrappers(body?.wrappers);
  if (
    typeof vaultId !== "string" ||
    !/^[0-9a-f-]{36}$/.test(vaultId) ||
    !wrappers
  )
    return null;
  return { vaultId, wrappers };
}

export async function POST(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, "write:vault");
    const tooMany = await limited(fid, "keys", 20);
    if (tooMany) return tooMany;
    const parsed = await readWrapperBody(req);
    if (!parsed) {
      return NextResponse.json(
        { ok: false, error: "A vault id and a recovery-code key are required" },
        { status: 400, headers: noStore },
      );
    }
    const created = await createVault(fid, parsed.vaultId, parsed.wrappers);
    if (!created) {
      return NextResponse.json(
        { ok: false, error: "You already have a vault. Unlock it instead." },
        { status: 409, headers: noStore },
      );
    }
    return NextResponse.json({ ok: true }, { status: 201, headers: noStore });
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, "write:vault");
    const tooMany = await limited(fid, "keys", 20);
    if (tooMany) return tooMany;
    const parsed = await readWrapperBody(req);
    if (!parsed) {
      return NextResponse.json(
        { ok: false, error: "Invalid vault keys" },
        { status: 400, headers: noStore },
      );
    }
    const updated = await updateWrappers(fid, parsed.vaultId, parsed.wrappers);
    if (!updated) {
      return NextResponse.json(
        { ok: false, error: "Vault not found" },
        { status: 404, headers: noStore },
      );
    }
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, "write:vault");
    const tooMany = await limited(fid, "keys", 20);
    if (tooMany) return tooMany;
    const body = await req.json().catch(() => null);
    if (body?.confirm !== VAULT_RESET_CONFIRMATION) {
      return NextResponse.json(
        {
          ok: false,
          error: `Send confirm: "${VAULT_RESET_CONFIRMATION}" to erase your vault.`,
        },
        { status: 400, headers: noStore },
      );
    }
    await resetVault(fid);
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return fail(error);
  }
}
