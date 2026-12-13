import type { PendingVault } from "@/lib/vault/client";

export type SetupStep = "why" | "code" | "passkey" | "saving" | "done";

export interface SetupProgress {
  pending: PendingVault | null;
  step: SetupStep;
  saved: boolean;
  confirm: string;
}

/**
 * Vault setup progress, kept in memory for this tab only.
 *
 * Saving the recovery kit hands focus to the browser's save dialog, and the
 * setup sheet could be mounted again while it was open. Each new mount made a
 * new recovery code and started over at the first step, so the kit the person
 * had just saved no longer matched. Keeping the progress here, outside the
 * component, keeps the same code and step across remounts. It is never written
 * to storage, because the pending vault holds the raw vault key.
 */
const progress = new Map<number, SetupProgress>();
const preparing = new Map<number, Promise<PendingVault>>();

const EMPTY: SetupProgress = {
  pending: null,
  step: "why",
  saved: false,
  confirm: "",
};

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
  progress.set(fid, { ...(progress.get(fid) ?? EMPTY), ...patch });
}

/** True once a recovery code has been shown, so setup should reopen. */
export function setupInProgress(fid: number | null | undefined): boolean {
  if (!fid) return false;
  const current = progress.get(fid);
  return !!current?.pending && current.step !== "why";
}

export function clearSetupProgress(fid: number): void {
  progress.delete(fid);
  preparing.delete(fid);
}

/**
 * Returns the pending vault for this fid, preparing it only once. A remount
 * while it is being prepared gets the same promise, so the code never changes.
 */
export function preparePendingOnce(
  fid: number,
  prepare: (fid: number) => Promise<PendingVault>,
): Promise<PendingVault> {
  const existing = progress.get(fid)?.pending;
  if (existing) return Promise.resolve(existing);
  const inFlight = preparing.get(fid);
  if (inFlight) return inFlight;
  const request = prepare(fid).then(
    (pending) => {
      if (preparing.get(fid) === request) {
        preparing.delete(fid);
        writeSetupProgress(fid, { pending });
      }
      return pending;
    },
    (error) => {
      if (preparing.get(fid) === request) preparing.delete(fid);
      throw error;
    },
  );
  preparing.set(fid, request);
  return request;
}
