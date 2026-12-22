import {
  addPendingSync,
  findStakingEvent,
  isTxHash,
  readPendingSyncs,
  removePendingSync,
} from "../../src/lib/hh2-stake-sync";

const STAKING = "0xB851cAE0c59ccc25c0385b522dE8DB01c370Fa1c";
const HASH = `0x${"ab".repeat(32)}` as const;
const word = (hex: string) => hex.padStart(64, "0");

function memoryStore() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

// Shape of the first real stake on Base: 200 HH2, tier 0, FID 3103, stake id 1.
const stakedLog = {
  address: STAKING.toLowerCase(),
  topics: [
    "0xa760e7cc3004f123d1b01e4d9420c972678d6a8fefc3524910c2a70e746d1745",
    `0x${word("11752fcf2ecd712cc1e2b37d2eb9b86a4ab79052")}`,
    `0x${word("1")}`,
  ] as `0x${string}`[],
  data: `0x${word("0")}${word("ad78ebc5ac6200000")}${word("6b51513f")}${word("c1f")}` as `0x${string}`,
};

describe("findStakingEvent", () => {
  it("reads the wallet, tier, amount and FID from a Staked event", () => {
    expect(findStakingEvent([stakedLog], STAKING, "Staked")).toEqual({
      account: "0x11752fcf2Ecd712CC1E2B37d2Eb9B86A4AB79052",
      stakeId: 1n,
      fid: 3103,
      amount: 200n * 10n ** 18n,
      tierIndex: 0,
    });
  });

  it("ignores other contracts and other events", () => {
    expect(
      findStakingEvent(
        [{ ...stakedLog, address: `0x${"1".repeat(40)}` }],
        STAKING,
        "Staked",
      ),
    ).toBeNull();
    expect(findStakingEvent([stakedLog], STAKING, "Withdrawn")).toBeNull();
  });
});

describe("pending syncs", () => {
  it("keeps one entry per transaction until it is recorded", () => {
    const store = memoryStore();
    addPendingSync({ kind: "stake", fid: 3103, txHash: HASH }, store);
    addPendingSync({ kind: "stake", fid: 3103, txHash: HASH }, store);
    expect(readPendingSyncs(store)).toEqual([
      { kind: "stake", fid: 3103, txHash: HASH },
    ]);
    removePendingSync(HASH, store);
    expect(readPendingSyncs(store)).toEqual([]);
  });

  it("survives corrupt or blocked storage", () => {
    const store = memoryStore();
    store.setItem("hh2_pending_stake_sync_v1", "{oops");
    expect(readPendingSyncs(store)).toEqual([]);
    expect(readPendingSyncs(null)).toEqual([]);
    expect(() =>
      addPendingSync({ kind: "stake", fid: 1, txHash: HASH }, null),
    ).not.toThrow();
  });

  it("accepts only full transaction hashes", () => {
    expect(isTxHash(HASH)).toBe(true);
    expect(isTxHash(STAKING)).toBe(false);
  });
});
