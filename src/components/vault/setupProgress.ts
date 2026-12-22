import type { PendingVault } from "@/lib/vault/client";
import { forgetSetup, loadSetup, saveSetup } from "@/lib/vault/setup-store";

export type SetupStep = "why" | "code" | "passkey" | "saving" | "done";

export interface SetupProgress {
  pending: PendingVault | null;
  step: SetupStep;
  saved: boolean;
  confirm: string;
}

/**
 * Vault setup progress.
 *
 * Saving the recovery kit hands the screen to the browser's save dialog or
 * file viewer. The setup sheet could be mounted again meanwhile, and on a
 * phone the whole app can reload. Each fresh start made a new recovery code
 * and went back to the first step, so the kit the person had just saved no
 * longer matched and they could never get past setup.
 *
 * Progress is kept here, outside the component, so a remount keeps the same
 * code and step. Once a code has been shown it is also kept, encrypted, in
 * setup-store.ts, so a reload keeps it too. It is deleted from there as soon
 * as setup is saved or closed.
 */
const progress = new Map<number, SetupProgress>();
const preparing = new Map<number, Promise<PendingVault>>();
/** Writes to the device store, one at a time per fid, in order. */
const storeQueue = new Map<number, Promise<void>>();
/** Bumped when setup is closed, so a restore that was under way is dropped. */
const generation = new Map<number, number>();

const EMPTY: SetupProgress = {
  pending: null,
  step: "why",
  saved: false,
  confirm: "",
};

function queueStore(fid: number, task: () => Promise<void>): Promise<void> {
  const next = (storeQueue.get(fid) ?? Promise.resolve())
    .then(task)
    .catch(() => {});
  storeQueue.set(fid, next);
  return next;
}

function persist(fid: number, current: SetupProgress): void {
  const { pending, step } = current;
  if (pending && (step === "code" || step === "passkey")) {
    const snapshot = {
      vaultId: pending.vaultId,
      raw: pending.raw,
      recoveryCode: pending.recoveryCode,
      wrappers: pending.wrappers,
      step,
      saved: current.saved,
      confirm: current.confirm,
    };
    void queueStore(fid, () => saveSetup(fid, snapshot));
  } else if (step === "saving" || step === "done") {
    // The vault is being saved to the server; the stored copy isn't needed.
    void queueStore(fid, () => forgetSetup(fid));
  }
}

export function readSetupProgress(fid: number): SetupProgress {
  const current = progress.get(fid);
  if (!current) return { ...EMPTY };
  // A save that was interrupted can't resume mid-flight: go back to the step
  // that starts it, with the same code.
  if (current.step === "saving") {
    return { ...current, step: current.pending ? "code" : "why" };
  }
  return { ...current };
}

export function writeSetupProgress(
  fid: number,
  patch: Partial<SetupProgress>,
): void {
  const next = { ...(progress.get(fid) ?? EMPTY), ...patch };
  progress.set(fid, next);
  persist(fid, next);
}

/** True once a recovery code has been shown, so setup should reopen. */
export function setupInProgress(fid: number | null | undefined): boolean {
  if (!fid) return false;
  const current = progress.get(fid);
  return !!current?.pending && current.step !== "why";
}

export function clearSetupProgress(fid: number): Promise<void> {
  progress.delete(fid);
  preparing.delete(fid);
  generation.set(fid, (generation.get(fid) ?? 0) + 1);
  return queueStore(fid, () => forgetSetup(fid));
}

/**
 * Brings back a setup that this device started before a reload. Resolves true
 * when a recovery code had already been shown, so setup should reopen. The
 * stored code wins over one prepared in this tab but not shown yet, because
 * it is the code the person may already have saved.
 */
export async function restoreSetupProgress(fid: number): Promise<boolean> {
  if (setupInProgress(fid)) return true;
  const startedAt = generation.get(fid) ?? 0;
  await storeQueue.get(fid);
  const stored = await loadSetup(fid);
  if ((generation.get(fid) ?? 0) !== startedAt) return false;
  if (setupInProgress(fid)) return true;
  if (!stored) return false;
  const { step, saved, confirm, ...pending } = stored;
  progress.set(fid, { pending, step, saved, confirm });
  return true;
}

/**
 * Returns the pending vault for this fid, preparing it only once. A remount
 * while it is being prepared gets the same promise, so the code never changes.
 * A setup kept on this device from before a reload is used instead of a new one.
 */
export function preparePendingOnce(
  fid: number,
  prepare: (fid: number) => Promise<PendingVault>,
): Promise<PendingVault> {
  const existing = progress.get(fid)?.pending;
  if (existing) return Promise.resolve(existing);
  const inFlight = preparing.get(fid);
  if (inFlight) return inFlight;
  const request: Promise<PendingVault> = Promise.all([
    restoreSetupProgress(fid).catch(() => false),
    prepare(fid),
  ]).then(
    ([restored, fresh]) => {
      if (preparing.get(fid) !== request) return fresh;
      preparing.delete(fid);
      const kept = restored ? progress.get(fid)?.pending : null;
      if (kept) return kept;
      writeSetupProgress(fid, { pending: fresh });
      return fresh;
    },
    (error) => {
      if (preparing.get(fid) === request) preparing.delete(fid);
      throw error;
    },
  );
  preparing.set(fid, request);
  return request;
}
