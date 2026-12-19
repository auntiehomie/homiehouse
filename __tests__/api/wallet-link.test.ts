import { NextRequest } from "next/server";
import { privateKeyToAccount } from "viem/accounts";
import { DELETE, GET, POST } from "@/app/api/wallet/link/route";
import { POST as CHALLENGE } from "@/app/api/wallet/link/challenge/route";
import { getDb } from "@/lib/db";
import { verifyFarcasterSignerAuth } from "@/lib/auth";
import { AuthError } from "@/lib/errors";
import {
  buildWalletLinkMessage,
  isSupportedChain,
  normalizeAddress,
  verifyWalletSignature,
} from "@/lib/wallet-link/server";

jest.mock("@/lib/auth", () => ({
  verifyFarcasterSignerAuth: jest.fn(async () => 7),
}));
jest.mock("@/lib/db", () => ({ getDb: jest.fn() }));
jest.mock("@/lib/ratelimit", () => ({
  rateLimit: jest.fn(async () => ({ success: true })),
}));
jest.mock("@/lib/hypersnap-protocol-auth", () => ({
  getHomieHouseAuthDomain: jest.fn(() => "homiehouse.app"),
}));

const BASE_SEPOLIA = 84532;
const account = privateKeyToAccount(
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
);

const request = (method: string, url: string, body?: unknown) =>
  new NextRequest(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/** A tiny in-memory stand-in for the two wallet-link tables. */
function fakeDb() {
  const challenges = new Map<string, Record<string, unknown>>();
  const wallets = new Map<string, Record<string, unknown>>();
  const query = jest.fn(async (text: string, params: unknown[] = []) => {
    const sql = text.replace(/\s+/g, " ").trim();
    if (sql.startsWith("CREATE") || sql.startsWith("DELETE FROM wallet_link_challenges WHERE expires_at"))
      return { rows: [], rowCount: 0 };
    if (sql.startsWith("INSERT INTO wallet_link_challenges")) {
      const [nonce, fid, address, chain_id, message, expires_at] = params;
      challenges.set(String(nonce), { fid, address, chain_id, message, expires_at });
      return { rows: [], rowCount: 1 };
    }
    if (sql.startsWith("DELETE FROM wallet_link_challenges")) {
      const [nonce, fid] = params;
      const row = challenges.get(String(nonce));
      if (!row || row.fid !== fid || (row.expires_at as Date) < new Date())
        return { rows: [], rowCount: 0 };
      challenges.delete(String(nonce));
      return { rows: [row], rowCount: 1 };
    }
    if (sql.startsWith("SELECT address, fid")) {
      const row = wallets.get(String(params[0]));
      return { rows: row ? [row] : [] };
    }
    if (sql.startsWith("SELECT COUNT")) {
      const n = [...wallets.values()].filter((w) => w.fid === params[0]).length;
      return { rows: [{ n }] };
    }
    if (sql.startsWith("INSERT INTO linked_wallets")) {
      const [address, fid, chain_id, kind] = params;
      if (wallets.has(String(address))) return { rows: [] };
      const row = { address, fid, chain_id, kind, created_at: "2026-12-19T00:00:00.000Z" };
      wallets.set(String(address), row);
      return { rows: [row] };
    }
    if (sql.startsWith("SELECT address, chain_id")) {
      return { rows: [...wallets.values()].filter((w) => w.fid === params[0]) };
    }
    if (sql.startsWith("DELETE FROM linked_wallets")) {
      const [fid, address] = params;
      const row = wallets.get(String(address));
      if (!row || row.fid !== fid) return { rows: [], rowCount: 0 };
      wallets.delete(String(address));
      return { rows: [], rowCount: 1 };
    }
    throw new Error(`unexpected query: ${sql}`);
  });
  return { query, challenges, wallets };
}

const mockAuth = verifyFarcasterSignerAuth as jest.Mock;
let db: ReturnType<typeof fakeDb>;

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.mockImplementation(async () => 7);
  db = fakeDb();
  (getDb as jest.Mock).mockReturnValue({ query: db.query });
});

async function challengeFor(address: string) {
  const res = await CHALLENGE(
    request("POST", "/api/wallet/link/challenge", { address, chainId: BASE_SEPOLIA }),
  );
  expect(res.status).toBe(200);
  return (await res.json()) as { nonce: string; message: string };
}

describe("wallet link helpers", () => {
  it("only allows Base Sepolia for now", () => {
    expect(isSupportedChain(BASE_SEPOLIA)).toBe(true);
    expect(isSupportedChain(8453)).toBe(false);
    expect(isSupportedChain("84532")).toBe(false);
  });

  it("normalizes addresses and rejects junk", () => {
    expect(normalizeAddress(account.address.toLowerCase())).toBe(account.address);
    expect(normalizeAddress("0x123")).toBeNull();
    expect(normalizeAddress(42)).toBeNull();
  });

  it("names the site, account, wallet, chain and nonce in the message", () => {
    const message = buildWalletLinkMessage({
      domain: "homiehouse.app",
      fid: 7,
      address: account.address,
      chainId: BASE_SEPOLIA,
      nonce: "11111111-2222-4333-8444-555555555555",
      issuedAt: new Date("2026-12-19T00:00:00Z"),
      expiresAt: new Date("2026-12-19T00:05:00Z"),
    });
    expect(message).toContain("homiehouse.app");
    expect(message).toContain("Account FID: 7");
    expect(message).toContain(`Wallet: ${account.address}`);
    expect(message).toContain("Chain ID: 84532");
    expect(message).toContain("Nonce: 11111111-2222-4333-8444-555555555555");
  });

  it("verifies an EOA signature offline and only on supported chains", async () => {
    const message = "hello";
    const good = await account.signMessage({ message });
    await expect(
      verifyWalletSignature({ address: account.address, chainId: BASE_SEPOLIA, message, signature: good }),
    ).resolves.toBe(true);
    await expect(
      verifyWalletSignature({ address: account.address, chainId: 1, message, signature: good }),
    ).resolves.toBe(false);
  });
});

describe("POST /api/wallet/link", () => {
  it("links a wallet after a valid signature", async () => {
    const { nonce, message } = await challengeFor(account.address);
    const signature = await account.signMessage({ message });
    const res = await POST(request("POST", "/api/wallet/link", { nonce, signature }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.wallet.address).toBe(account.address);
    expect(db.wallets.get(account.address.toLowerCase())?.fid).toBe(7);
  });

  it("uses a challenge only once", async () => {
    const { nonce, message } = await challengeFor(account.address);
    const signature = await account.signMessage({ message });
    await POST(request("POST", "/api/wallet/link", { nonce, signature }));
    const again = await POST(request("POST", "/api/wallet/link", { nonce, signature }));
    expect(again.status).toBe(410);
  });

  it("does not let another account use someone else's challenge", async () => {
    const { nonce, message } = await challengeFor(account.address);
    const signature = await account.signMessage({ message });
    mockAuth.mockImplementation(async () => 99);
    const res = await POST(request("POST", "/api/wallet/link", { nonce, signature }));
    expect(res.status).toBe(410);
    expect(db.wallets.size).toBe(0);
  });

  it("refuses an address already linked to another account", async () => {
    const first = await challengeFor(account.address);
    await POST(
      request("POST", "/api/wallet/link", {
        nonce: first.nonce,
        signature: await account.signMessage({ message: first.message }),
      }),
    );
    mockAuth.mockImplementation(async () => 99);
    const second = await challengeFor(account.address);
    const res = await POST(
      request("POST", "/api/wallet/link", {
        nonce: second.nonce,
        signature: await account.signMessage({ message: second.message }),
      }),
    );
    expect(res.status).toBe(409);
    expect(db.wallets.get(account.address.toLowerCase())?.fid).toBe(7);
  });

  it("rejects malformed input", async () => {
    const res = await POST(request("POST", "/api/wallet/link", { nonce: "x", signature: "nope" }));
    expect(res.status).toBe(400);
  });

  it("refuses mainnet challenges", async () => {
    const res = await CHALLENGE(
      request("POST", "/api/wallet/link/challenge", { address: account.address, chainId: 8453 }),
    );
    expect(res.status).toBe(400);
  });

  it("passes auth errors through", async () => {
    mockAuth.mockRejectedValueOnce(new AuthError("Missing scope", 403));
    const res = await CHALLENGE(
      request("POST", "/api/wallet/link/challenge", { address: account.address, chainId: BASE_SEPOLIA }),
    );
    expect(res.status).toBe(403);
    expect(mockAuth).toHaveBeenCalledWith(expect.anything(), "write:wallet");
  });
});

describe("GET and DELETE /api/wallet/link", () => {
  it("lists and unlinks only your own wallets", async () => {
    const { nonce, message } = await challengeFor(account.address);
    await POST(
      request("POST", "/api/wallet/link", { nonce, signature: await account.signMessage({ message }) }),
    );

    const list = await (await GET(request("GET", "/api/wallet/link"))).json();
    expect(list.wallets).toHaveLength(1);

    mockAuth.mockImplementation(async () => 99);
    const notYours = await DELETE(request("DELETE", "/api/wallet/link", { address: account.address }));
    expect(notYours.status).toBe(404);

    mockAuth.mockImplementation(async () => 7);
    const removed = await DELETE(request("DELETE", "/api/wallet/link", { address: account.address }));
    expect(removed.status).toBe(200);
    expect(db.wallets.size).toBe(0);
  });
});
