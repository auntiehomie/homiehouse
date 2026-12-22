import { decodeEventLog, type Hex } from "viem";
import { HH2_STAKING_ABI } from "./hh2-contracts";

/**
 * A confirmed staking transaction the app has not recorded yet. Kept in the
 * browser so a closed tab or failed request can't leave a stake with no boost
 * and no Withdraw button.
 */
export interface PendingStakeSync {
  kind: "stake" | "withdraw";
  fid: number;
  txHash: Hex;
}

export interface StakingEvent {
  account: `0x${string}`;
  stakeId: bigint;
  fid: number;
  amount: bigint;
  /** Only present on Staked events. */
  tierIndex?: number;
}

const STORAGE_KEY = "hh2_pending_stake_sync_v1";
const TX_HASH = /^0x[0-9a-fA-F]{64}$/;

export function isTxHash(value: string): value is Hex {
  return TX_HASH.test(value);
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStore(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readPendingSyncs(
  store: Store | null = browserStore(),
): PendingStakeSync[] {
  try {
    const parsed: unknown = JSON.parse(store?.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PendingStakeSync =>
        !!item &&
        (item.kind === "stake" || item.kind === "withdraw") &&
        Number.isSafeInteger(item.fid) &&
        typeof item.txHash === "string" &&
        isTxHash(item.txHash),
    );
  } catch {
    return [];
  }
}

function write(items: PendingStakeSync[], store: Store | null) {
  try {
    if (items.length) store?.setItem(STORAGE_KEY, JSON.stringify(items));
    else store?.removeItem(STORAGE_KEY);
  } catch {
    /* Storage can be unavailable; recovery by transaction hash still works. */
  }
}

export function addPendingSync(
  item: PendingStakeSync,
  store: Store | null = browserStore(),
) {
  write(
    [...readPendingSyncs(store).filter((p) => p.txHash !== item.txHash), item],
    store,
  );
}

export function removePendingSync(
  txHash: Hex,
  store: Store | null = browserStore(),
) {
  write(
    readPendingSyncs(store).filter((p) => p.txHash !== txHash),
    store,
  );
}

/** Find this contract's Staked or Withdrawn event in a receipt's logs. */
export function findStakingEvent(
  logs: readonly { address: string; data: Hex; topics: readonly Hex[] }[],
  stakingAddress: string,
  eventName: "Staked" | "Withdrawn",
): StakingEvent | null {
  for (const log of logs) {
    if (log.address.toLowerCase() !== stakingAddress.toLowerCase()) continue;
    try {
      const decoded = decodeEventLog({
        abi: HH2_STAKING_ABI,
        data: log.data,
        topics: log.topics as [Hex, ...Hex[]],
      });
      if (decoded.eventName !== eventName) continue;
      if (decoded.eventName === "Staked") {
        const { account, stakeId, fid, amount, tierId } = decoded.args;
        return {
          account,
          stakeId,
          fid: Number(fid),
          amount,
          tierIndex: tierId,
        };
      }
      if (decoded.eventName === "Withdrawn") {
        const { account, stakeId, fid, amount } = decoded.args;
        return { account, stakeId, fid: Number(fid), amount };
      }
    } catch {
      /* ignore unrelated logs */
    }
  }
  return null;
}
