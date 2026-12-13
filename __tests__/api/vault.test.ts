import { NextRequest } from "next/server";
import { DELETE, GET, POST } from "@/app/api/vault/route";
import { PUT } from "@/app/api/vault/items/route";
import { getDb } from "@/lib/db";
import { verifyFarcasterSignerAuth } from "@/lib/auth";
import { AuthError } from "@/lib/errors";
import { parseItems, parseWrappers } from "@/lib/vault/server";

jest.mock("@/lib/auth", () => ({
  verifyFarcasterSignerAuth: jest.fn(async () => 7),
}));
jest.mock("@/lib/db", () => ({ getDb: jest.fn() }));
jest.mock("@/lib/ratelimit", () => ({
  rateLimit: jest.fn(async () => ({ success: true })),
}));

const VAULT_ID = "11111111-2222-4333-8444-555555555555";
const recovery = {
  id: "w1",
  kind: "recovery",
  salt: "c2FsdA==",
  iv: "aXZpdml2aXZpdml2",
  wrapped: "d3JhcHBlZA==",
  createdAt: "2026-12-12T00:00:00.000Z",
};
const item = {
  id: "note-1",
  kind: "note",
  iv: "aXZpdml2aXZpdml2",
  ciphertext: "Y2lwaGVy",
  updatedAt: "2026-12-12T00:00:00.000Z",
};

const request = (method: string, url: string, body?: unknown) =>
  new NextRequest(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

describe("vault validation", () => {
  it("requires a recovery-code wrapper so a lost passkey never locks someone out", () => {
    expect(parseWrappers([recovery])).toHaveLength(1);
    const passkeyOnly = { ...recovery, kind: "passkey", credentialId: "abc_-" };
    expect(parseWrappers([passkeyOnly])).toBeNull();
    expect(parseWrappers([recovery, passkeyOnly])).toHaveLength(2);
    expect(
      parseWrappers([recovery, { ...passkeyOnly, credentialId: undefined }]),
    ).toBeNull();
  });

  it("accepts only base64 ciphertext and strips content from tombstones", () => {
    expect(parseItems([item])).toEqual([item]);
    expect(parseItems([{ ...item, ciphertext: "plain text note" }])).toBeNull();
    expect(parseItems([{ ...item, kind: "secret" }])).toBeNull();
    expect(
      parseItems([
        {
          id: "n2",
          kind: "note",
          updatedAt: item.updatedAt,
          deleted: true,
          ciphertext: "abc",
        },
      ]),
    ).toEqual([
      {
        id: "n2",
        kind: "note",
        iv: "",
        ciphertext: "",
        updatedAt: item.updatedAt,
        deleted: true,
      },
    ]);
    expect(parseItems([])).toBeNull();
    expect(
      parseItems(
        Array.from({ length: 101 }, (_, i) => ({ ...item, id: `n${i}` })),
      ),
    ).toBeNull();
  });
});

describe("vault routes", () => {
  const query = jest.fn();
  let vaultRow: Record<string, unknown> | null;

  beforeEach(() => {
    jest.clearAllMocks();
    vaultRow = null;
    (verifyFarcasterSignerAuth as jest.Mock).mockResolvedValue(7);
    query.mockImplementation(async (text: string) => {
      if (text.includes("CREATE TABLE")) return { rows: [] };
      if (text.startsWith("SELECT vault_id"))
        return { rows: vaultRow ? [vaultRow] : [] };
      if (text.startsWith("INSERT INTO vault_keys"))
        return { rows: [], rowCount: vaultRow ? 0 : 1 };
      if (text.startsWith("SELECT COUNT")) return { rows: [{ n: 0 }] };
      if (text.startsWith("SELECT item_id")) return { rows: [] };
      return { rows: [], rowCount: 1 };
    });
    (getDb as jest.Mock).mockReturnValue({ query });
  });

  it("creates a vault from wrapped keys", async () => {
    const res = await POST(
      request("POST", "/api/vault", {
        vaultId: VAULT_ID,
        wrappers: [recovery],
      }),
    );
    expect(res.status).toBe(201);
    expect(verifyFarcasterSignerAuth).toHaveBeenCalledWith(
      expect.anything(),
      "write:vault",
    );
    const insert = query.mock.calls.find(([text]) =>
      text.startsWith("INSERT INTO vault_keys"),
    );
    expect(insert?.[1]).toEqual([7, VAULT_ID, JSON.stringify([recovery])]);
  });

  it("will not overwrite an existing vault", async () => {
    vaultRow = {
      vault_id: VAULT_ID,
      version: 1,
      wrappers: [recovery],
      created_at: new Date(),
    };
    const res = await POST(
      request("POST", "/api/vault", {
        vaultId: VAULT_ID,
        wrappers: [recovery],
      }),
    );
    expect(res.status).toBe(409);
  });

  it("returns the signed-in person's vault only", async () => {
    vaultRow = {
      vault_id: VAULT_ID,
      version: 1,
      wrappers: [recovery],
      created_at: new Date("2026-12-12"),
    };
    const res = await GET(request("GET", "/api/vault"));
    const body = await res.json();
    expect(body.vault.vaultId).toBe(VAULT_ID);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const select = query.mock.calls.find(([text]) =>
      text.startsWith("SELECT vault_id"),
    );
    expect(select?.[1]).toEqual([7]);
  });

  it("lists only drafts when the compose window asks for them", async () => {
    vaultRow = {
      vault_id: VAULT_ID,
      version: 1,
      wrappers: [recovery],
      created_at: new Date("2026-12-12"),
    };
    await GET(request("GET", "/api/vault?kind=draft"));
    const draftSelect = query.mock.calls.find(([text]) =>
      text.startsWith("SELECT item_id"),
    );
    expect(draftSelect?.[1]).toEqual([7, null, "draft"]);

    query.mockClear();
    await GET(request("GET", "/api/vault?kind=secret"));
    const anySelect = query.mock.calls.find(([text]) =>
      text.startsWith("SELECT item_id"),
    );
    expect(anySelect?.[1]).toEqual([7, null, null]);
  });

  it("rejects unauthenticated requests", async () => {
    (verifyFarcasterSignerAuth as jest.Mock).mockRejectedValue(
      new AuthError("Missing x-session-token header", 401),
    );
    const res = await GET(request("GET", "/api/vault"));
    expect(res.status).toBe(401);
  });

  it("saves ciphertext only when the vault id matches", async () => {
    vaultRow = {
      vault_id: VAULT_ID,
      version: 1,
      wrappers: [recovery],
      created_at: new Date(),
    };
    const wrong = await PUT(
      request("PUT", "/api/vault/items", {
        vaultId: "99999999-2222-4333-8444-555555555555",
        items: [item],
      }),
    );
    expect(wrong.status).toBe(404);
    const ok = await PUT(
      request("PUT", "/api/vault/items", { vaultId: VAULT_ID, items: [item] }),
    );
    expect(ok.status).toBe(200);
    const upsert = query.mock.calls.find(([text]) =>
      text.startsWith("INSERT INTO vault_items"),
    );
    expect(upsert?.[0]).toContain(
      "WHERE vault_items.updated_at <= EXCLUDED.updated_at",
    );
    expect(upsert?.[1]).toEqual([
      7,
      "note-1",
      "note",
      item.iv,
      item.ciphertext,
      false,
      item.updatedAt,
    ]);
  });

  it("needs a typed confirmation to erase the vault", async () => {
    expect(
      (await DELETE(request("DELETE", "/api/vault", { confirm: "yes" })))
        .status,
    ).toBe(400);
    expect(query.mock.calls.some(([text]) => text.startsWith("DELETE"))).toBe(
      false,
    );
    expect(
      (
        await DELETE(
          request("DELETE", "/api/vault", { confirm: "RESET MY VAULT" }),
        )
      ).status,
    ).toBe(200);
    expect(
      query.mock.calls
        .filter(([text]) => text.startsWith("DELETE"))
        .map(([, params]) => params),
    ).toEqual([[7], [7]]);
  });
});
