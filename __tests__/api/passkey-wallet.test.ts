import { NextRequest } from "next/server";
import { DELETE, GET, PATCH, POST } from "@/app/api/wallet/passkey/route";
import { POST as BUNDLER } from "@/app/api/wallet/bundler/route";
import { getDb } from "@/lib/db";
import { verifyFarcasterSignerAuth } from "@/lib/auth";
import { AuthError } from "@/lib/errors";

jest.mock("@/lib/auth", () => ({
  verifyFarcasterSignerAuth: jest.fn(async () => 7),
}));
jest.mock("@/lib/db", () => ({ getDb: jest.fn() }));
jest.mock("@/lib/ratelimit", () => ({
  rateLimit: jest.fn(async () => ({ success: true })),
}));
jest.mock("@/lib/passkey-wallet/server", () => {
  const actual = jest.requireActual("@/lib/passkey-wallet/server");
  return {
    ...actual,
    computeWalletAddress: jest.fn(),
    walletUsesPasskey: jest.fn(),
  };
});

import { computeWalletAddress, walletUsesPasskey } from "@/lib/passkey-wallet/server";

const WALLET = "0x1111111111111111111111111111111111111111";
const RECOVERY = "0x3333333333333333333333333333333333333333";
const KEY_A = `0x${"11".repeat(64)}`;
const KEY_B = `0x${"22".repeat(64)}`;

const request = (method: string, url: string, body?: unknown) =>
  new NextRequest(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/** One passkey_wallets table in memory. */
function fakeDb() {
  const rows = new Map<string, Record<string, unknown>>();
  const key = (fid: unknown, chain: unknown) => `${fid}:${chain}`;
  const query = jest.fn(async (text: string, params: unknown[] = []) => {
    const sql = text.replace(/\s+/g, " ").trim();
    if (sql.startsWith("CREATE")) return { rows: [] };
    if (sql.startsWith("SELECT * FROM passkey_wallets")) {
      const row = rows.get(key(params[0], params[1]));
      return { rows: row ? [row] : [] };
    }
    if (sql.startsWith("INSERT INTO passkey_wallets")) {
      const [fid, chain, address, cred, pub, recovery] = params;
      if (rows.has(key(fid, chain))) return { rows: [] };
      const now = "2026-12-19T00:00:00.000Z";
      const row = {
        fid, chain_id: chain, address, credential_id: cred, public_key: pub,
        initial_credential_id: cred, initial_public_key: pub, recovery_address: recovery,
        created_at: now, updated_at: now,
      };
      rows.set(key(fid, chain), row);
      return { rows: [row] };
    }
    if (sql.startsWith("UPDATE passkey_wallets")) {
      const row = rows.get(key(params[0], params[1]));
      if (!row) return { rows: [] };
      Object.assign(row, { credential_id: params[2], public_key: params[3] });
      return { rows: [row] };
    }
    if (sql.startsWith("DELETE FROM passkey_wallets")) {
      const existed = rows.delete(key(params[0], params[1]));
      return { rows: [], rowCount: existed ? 1 : 0 };
    }
    throw new Error(`unexpected query: ${sql}`);
  });
  return { query, rows };
}

const mockAuth = verifyFarcasterSignerAuth as jest.Mock;
const mockCompute = computeWalletAddress as jest.Mock;
const mockUses = walletUsesPasskey as jest.Mock;
let db: ReturnType<typeof fakeDb>;

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.mockImplementation(async () => 7);
  mockCompute.mockResolvedValue(WALLET);
  mockUses.mockResolvedValue(true);
  db = fakeDb();
  (getDb as jest.Mock).mockReturnValue({ query: db.query });
  delete process.env.PASSKEY_WALLET_BUNDLER_URL;
});

const newWallet = { address: WALLET, credentialId: "cred-a", publicKey: KEY_A, recoveryAddress: RECOVERY };

describe("/api/wallet/passkey", () => {
  it("saves a wallet whose address matches its owners", async () => {
    const res = await POST(request("POST", "/api/wallet/passkey", newWallet));
    expect(res.status).toBe(201);
    expect(mockAuth).toHaveBeenCalledWith(expect.anything(), "write:wallet");
    const { wallet } = await (await GET(request("GET", "/api/wallet/passkey"))).json();
    expect(wallet).toMatchObject({ address: WALLET, credentialId: "cred-a", initialCredentialId: "cred-a" });
  });

  it("refuses an address that doesn't match the passkey and recovery key", async () => {
    mockCompute.mockResolvedValue("0x9999999999999999999999999999999999999999");
    const res = await POST(request("POST", "/api/wallet/passkey", newWallet));
    expect(res.status).toBe(400);
    expect(db.rows.size).toBe(0);
  });

  it("keeps one wallet per account", async () => {
    await POST(request("POST", "/api/wallet/passkey", newWallet));
    const again = await POST(request("POST", "/api/wallet/passkey", newWallet));
    expect(again.status).toBe(409);
  });

  it("switches passkeys only once the wallet uses the new one", async () => {
    await POST(request("POST", "/api/wallet/passkey", newWallet));
    mockUses.mockResolvedValueOnce(false);
    const early = await PATCH(request("PATCH", "/api/wallet/passkey", { credentialId: "cred-b", publicKey: KEY_B }));
    expect(early.status).toBe(409);

    const done = await PATCH(request("PATCH", "/api/wallet/passkey", { credentialId: "cred-b", publicKey: KEY_B }));
    expect(done.status).toBe(200);
    const { wallet } = await done.json();
    expect(wallet).toMatchObject({ credentialId: "cred-b", initialCredentialId: "cred-a" });
  });

  it("forgets the wallet", async () => {
    await POST(request("POST", "/api/wallet/passkey", newWallet));
    expect((await DELETE(request("DELETE", "/api/wallet/passkey"))).status).toBe(200);
    expect(db.rows.size).toBe(0);
  });

  it("rejects bad bodies and passes auth errors through", async () => {
    expect((await POST(request("POST", "/api/wallet/passkey", { address: WALLET }))).status).toBe(400);
    mockAuth.mockRejectedValueOnce(new AuthError("Missing scope", 403));
    expect((await POST(request("POST", "/api/wallet/passkey", newWallet))).status).toBe(403);
  });
});

describe("/api/wallet/bundler", () => {
  const send = (sender: string) =>
    request("POST", "/api/wallet/bundler", {
      jsonrpc: "2.0",
      id: 1,
      method: "eth_sendUserOperation",
      params: [{ sender }, "0x0000000071727De22E5E9d8BAf0edAc6f37da032"],
    });

  it("is off until a bundler is configured", async () => {
    expect((await BUNDLER(send(WALLET))).status).toBe(503);
  });

  it("forwards your own wallet's operations and refuses others", async () => {
    process.env.PASSKEY_WALLET_BUNDLER_URL = "https://bundler.example/rpc?apikey=secret";
    await POST(request("POST", "/api/wallet/passkey", newWallet));
    const fetchMock = jest
      .spyOn(global, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0xhash" })));

    const ok = await BUNDLER(send(WALLET));
    expect(ok.status).toBe(200);
    expect((await ok.json()).result).toBe("0xhash");
    expect(fetchMock).toHaveBeenCalledWith("https://bundler.example/rpc?apikey=secret", expect.anything());

    const other = await BUNDLER(send("0x2222222222222222222222222222222222222222"));
    expect(other.status).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockRestore();
  });
});
