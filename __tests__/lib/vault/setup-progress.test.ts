import type { PendingVault } from "@/lib/vault/client";
import {
  clearSetupProgress,
  preparePendingOnce,
  readSetupProgress,
  setupInProgress,
  writeSetupProgress,
} from "@/components/vault/setupProgress";

const FID = 7;

function fakePending(code: string): PendingVault {
  return {
    vaultId: `vault-${code}`,
    raw: new Uint8Array(32),
    recoveryCode: code,
    wrappers: [],
  };
}

afterEach(() => clearSetupProgress(FID));

describe("vault setup progress", () => {
  it("prepares the vault once, so a remount keeps the same recovery code", async () => {
    let calls = 0;
    const prepare = jest.fn(async () => fakePending(`HHV1-CODE-${++calls}`));

    const [first, second] = await Promise.all([
      preparePendingOnce(FID, prepare),
      preparePendingOnce(FID, prepare),
    ]);
    const third = await preparePendingOnce(FID, prepare);

    expect(prepare).toHaveBeenCalledTimes(1);
    expect(second.recoveryCode).toBe(first.recoveryCode);
    expect(third.recoveryCode).toBe(first.recoveryCode);
  });

  it("returns to the code step after a remount, with the same code", async () => {
    const pending = await preparePendingOnce(FID, async () =>
      fakePending("HHV1-AAAA"),
    );
    writeSetupProgress(FID, { pending, step: "code", saved: true });

    const restored = readSetupProgress(FID);
    expect(restored.step).toBe("code");
    expect(restored.saved).toBe(true);
    expect(restored.pending?.recoveryCode).toBe("HHV1-AAAA");
    expect(setupInProgress(FID)).toBe(true);
  });

  it("resumes an interrupted save at the code step", () => {
    writeSetupProgress(FID, { pending: fakePending("HHV1-BBBB"), step: "saving" });
    expect(readSetupProgress(FID).step).toBe("code");
  });

  it("starts fresh after setup is closed", async () => {
    writeSetupProgress(FID, { pending: fakePending("HHV1-CCCC"), step: "code" });
    clearSetupProgress(FID);

    expect(readSetupProgress(FID)).toEqual({
      pending: null,
      step: "why",
      saved: false,
      confirm: "",
    });
    expect(setupInProgress(FID)).toBe(false);
    const next = await preparePendingOnce(FID, async () =>
      fakePending("HHV1-DDDD"),
    );
    expect(next.recoveryCode).toBe("HHV1-DDDD");
  });

  it("does not reopen setup before a code has been shown", () => {
    writeSetupProgress(FID, { pending: fakePending("HHV1-EEEE"), step: "why" });
    expect(setupInProgress(FID)).toBe(false);
    expect(setupInProgress(null)).toBe(false);
  });

  it("drops a code that finishes preparing after setup was closed", async () => {
    let resolve: (value: PendingVault) => void = () => {};
    const request = preparePendingOnce(
      FID,
      () => new Promise<PendingVault>((r) => (resolve = r)),
    );
    clearSetupProgress(FID);
    resolve(fakePending("HHV1-FFFF"));
    await request;
    expect(readSetupProgress(FID).pending).toBeNull();
  });
});
