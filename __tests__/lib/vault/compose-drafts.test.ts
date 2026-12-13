import {
  COMPOSE_DRAFT_ID,
  type ComposeDraft,
  decryptDraft,
  pushDraft,
} from "@/lib/vault/client";
import {
  encryptItem,
  generateVaultKeyBytes,
  importVaultKey,
} from "@/lib/vault/crypto";
import { pickNewerDraft } from "@/components/vault/useComposeDraft";

jest.mock("@/lib/client-auth", () => ({
  getAuthHeaders: jest.fn(() => ({ "x-session-token": "test-session" })),
}));

const FID = 7;
const VAULT_ID = "11111111-2222-4333-8444-555555555555";

const draft = (text: string, timestamp: number): ComposeDraft => ({
  text,
  imageUrls: [],
  stickerUrls: [],
  selectedChannel: "learn",
  timestamp,
});

async function newKey() {
  return importVaultKey(generateVaultKeyBytes());
}

describe("decryptDraft", () => {
  it("reads back an encrypted draft", async () => {
    const key = await newKey();
    const saved = draft("half a thought about my shop", 1_765_000_000_000);
    const item = await encryptItem({
      key,
      fid: FID,
      id: COMPOSE_DRAFT_ID,
      kind: "draft",
      value: saved,
      updatedAt: new Date(saved.timestamp).toISOString(),
    });
    expect(await decryptDraft(key, FID, [item])).toEqual(saved);
  });

  it("ignores notes, cleared drafts and drafts sealed for another account", async () => {
    const key = await newKey();
    const saved = draft("secret", 1);
    const note = await encryptItem({
      key,
      fid: FID,
      id: COMPOSE_DRAFT_ID,
      kind: "note",
      value: saved,
      updatedAt: "2026-12-13T00:00:00.000Z",
    });
    expect(await decryptDraft(key, FID, [note])).toBeNull();

    const tombstone = {
      id: COMPOSE_DRAFT_ID,
      kind: "draft" as const,
      iv: "",
      ciphertext: "",
      updatedAt: "2026-12-13T00:00:00.000Z",
      deleted: true,
    };
    expect(await decryptDraft(key, FID, [tombstone])).toBeNull();

    const otherAccount = await encryptItem({
      key,
      fid: FID + 1,
      id: COMPOSE_DRAFT_ID,
      kind: "draft",
      value: saved,
      updatedAt: "2026-12-13T00:00:00.000Z",
    });
    expect(await decryptDraft(key, FID, [otherAccount])).toBeNull();
  });
});

describe("pushDraft", () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, stale: [] }),
    });
    (global as unknown as { fetch: typeof fetch }).fetch =
      fetchMock as unknown as typeof fetch;
  });

  function sentItems() {
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/vault/items");
    expect(init.method).toBe("PUT");
    const body = JSON.parse(init.body);
    expect(body.vaultId).toBe(VAULT_ID);
    return body.items;
  }

  it("sends only ciphertext, never the draft's words", async () => {
    const key = await newKey();
    const saved = draft("my launch plan for Friday", 1_765_000_000_000);
    await pushDraft({ key, fid: FID, vaultId: VAULT_ID, draft: saved });
    const [item] = sentItems();
    expect(item).toMatchObject({
      id: COMPOSE_DRAFT_ID,
      kind: "draft",
      updatedAt: new Date(saved.timestamp).toISOString(),
    });
    expect(JSON.stringify(item)).not.toContain("launch plan");
    expect(await decryptDraft(key, FID, [item])).toEqual(saved);
  });

  it("clears the draft with a tombstone", async () => {
    const key = await newKey();
    await pushDraft({ key, fid: FID, vaultId: VAULT_ID, draft: null });
    const [item] = sentItems();
    expect(item).toMatchObject({
      id: COMPOSE_DRAFT_ID,
      kind: "draft",
      iv: "",
      ciphertext: "",
      deleted: true,
    });
  });
});

describe("pickNewerDraft", () => {
  it("keeps whichever draft was edited last", () => {
    const vault = draft("from the vault", 200);
    const local = draft("from this browser", 100);
    expect(pickNewerDraft(vault, local)).toBe(vault);
    expect(pickNewerDraft(vault, { ...local, timestamp: 300 })).toEqual({
      ...local,
      timestamp: 300,
    });
    expect(pickNewerDraft(null, local)).toBe(local);
    expect(pickNewerDraft(vault, null)).toBe(vault);
    expect(pickNewerDraft(null, null)).toBeNull();
  });
});
