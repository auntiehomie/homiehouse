import type { PendingVault } from "@/lib/vault/client";
import type { StoredSetup } from "@/lib/vault/setup-store";

// An in-memory stand-in for the IndexedDB store, shared with the module under
// test. It survives jest.resetModules(), which stands in for a page reload.
const mockStored = new Map<number, StoredSetup>();

jest.mock("@/lib/vault/setup-store", () => ({
  saveSetup: jest.fn(async (fid: number, setup: StoredSetup) => {
    mockStored.set(fid, setup);
  }),
  loadSetup: jest.fn(async (fid: number) => mockStored.get(fid) ?? null),
  forgetSetup: jest.fn(async (fid: number) => {
    mockStored.delete(fid);
  }),
}));

type Progress = typeof import("@/components/vault/setupProgress");

const FID = 11;

function fakePending(code: string): PendingVault {
  return {
    vaultId: `vault-${code}`,
    raw: new Uint8Array(32).fill(7),
    recoveryCode: code,
    wrappers: [],
  };
}

/** Loads the progress module fresh, the way a reload starts with empty memory. */
function freshPage(): Progress {
  let mod!: Progress;
  jest.isolateModules(() => {
    mod = require("@/components/vault/setupProgress");
  });
  return mod;
}

async function settle() {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
}

beforeEach(() => mockStored.clear());

describe("vault setup across a reload", () => {
  it("keeps the same code and step after the page reloads", async () => {
    const before = freshPage();
    const pending = await before.preparePendingOnce(FID, async () =>
      fakePending("HHV1-KEEP"),
    );
    before.writeSetupProgress(FID, { pending, step: "code", saved: true });
    await settle();

    const after = freshPage();
    expect(after.setupInProgress(FID)).toBe(false);
    await expect(after.restoreSetupProgress(FID)).resolves.toBe(true);
    const restored = after.readSetupProgress(FID);
    expect(restored.step).toBe("code");
    expect(restored.saved).toBe(true);
    expect(restored.pending?.recoveryCode).toBe("HHV1-KEEP");
    expect(Array.from(restored.pending!.raw)).toEqual(Array(32).fill(7));
  });

  it("uses the kept code instead of making a new one", async () => {
    const before = freshPage();
    before.writeSetupProgress(FID, {
      pending: fakePending("HHV1-SAVED"),
      step: "passkey",
    });
    await settle();

    const after = freshPage();
    const prepare = jest.fn(async () => fakePending("HHV1-NEW"));
    const pending = await after.preparePendingOnce(FID, prepare);
    expect(pending.recoveryCode).toBe("HHV1-SAVED");
    expect(after.readSetupProgress(FID).step).toBe("passkey");
  });

  it("does not keep anything before a code is shown", async () => {
    const before = freshPage();
    await before.preparePendingOnce(FID, async () => fakePending("HHV1-WHY"));
    await settle();
    expect(mockStored.has(FID)).toBe(false);
  });

  it("forgets the kept setup once it is saved or closed", async () => {
    const page = freshPage();
    page.writeSetupProgress(FID, {
      pending: fakePending("HHV1-GONE"),
      step: "code",
    });
    await settle();
    expect(mockStored.has(FID)).toBe(true);

    page.writeSetupProgress(FID, { step: "saving" });
    await settle();
    expect(mockStored.has(FID)).toBe(false);

    page.writeSetupProgress(FID, { step: "code" });
    await settle();
    expect(mockStored.has(FID)).toBe(true);

    await page.clearSetupProgress(FID);
    expect(mockStored.has(FID)).toBe(false);
    await expect(freshPage().restoreSetupProgress(FID)).resolves.toBe(false);
  });
});
