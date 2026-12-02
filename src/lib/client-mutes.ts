'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { ensureAuthHeaders, getStoredFid } from '@/lib/client-auth';
import type { MutedAccount } from '@/lib/mutes';

/**
 * Muted accounts, shared by every feed and Settings.
 *
 * Mutes are applied and saved on this device immediately, then synced to the
 * server (/api/mutes) so they follow the account across devices. Changes that
 * can't reach the server yet (offline, read-only session) are kept as pending
 * and replayed on the next sync, so a mute never silently disappears.
 */

export type MuteTarget = Omit<MutedAccount, 'mutedAt'>;

interface Persisted {
  accounts: MutedAccount[];
  pendingMutes: number[];
  pendingUnmutes: number[];
}

interface Snapshot {
  viewerFid: number | null;
  accounts: MutedAccount[];
  fids: Set<number>;
  usernames: Set<string>;
  loaded: boolean;
  syncError: string | null;
}

const EMPTY: Persisted = { accounts: [], pendingMutes: [], pendingUnmutes: [] };
const listeners = new Set<() => void>();
let state: Persisted = EMPTY;
let viewerFid: number | null = null;
let loaded = false;
let syncError: string | null = null;
let snapshot: Snapshot = buildSnapshot();
let syncing: Promise<void> | null = null;

const keyFor = (fid: number | null) => `hh_muted_accounts:${fid ?? 'anon'}`;

function buildSnapshot(): Snapshot {
  return {
    viewerFid,
    accounts: state.accounts,
    fids: new Set(state.accounts.map(a => a.fid)),
    usernames: new Set(state.accounts.map(a => a.username?.toLowerCase()).filter((u): u is string => Boolean(u))),
    loaded,
    syncError,
  };
}

function emit() {
  snapshot = buildSnapshot();
  listeners.forEach(listener => listener());
}

function readLocal(fid: number | null): Persisted {
  try {
    const parsed = JSON.parse(localStorage.getItem(keyFor(fid)) || 'null');
    if (!parsed || !Array.isArray(parsed.accounts)) return EMPTY;
    return {
      accounts: parsed.accounts.filter((a: any) => Number.isSafeInteger(a?.fid) && a.fid > 0),
      pendingMutes: Array.isArray(parsed.pendingMutes) ? parsed.pendingMutes.filter(Number.isSafeInteger) : [],
      pendingUnmutes: Array.isArray(parsed.pendingUnmutes) ? parsed.pendingUnmutes.filter(Number.isSafeInteger) : [],
    };
  } catch { return EMPTY; }
}

function writeLocal() {
  try { localStorage.setItem(keyFor(viewerFid), JSON.stringify(state)); } catch { /* storage full or private mode */ }
}

function update(next: Persisted) {
  state = next;
  writeLocal();
  emit();
}

const without = (list: number[], fid: number) => list.filter(f => f !== fid);

/** Merge the server list with this device's not-yet-synced changes. */
export function mergeWithServer(local: Persisted, server: MutedAccount[]): Persisted {
  const byFid = new Map(server.map(a => [a.fid, a]));
  for (const fid of local.pendingMutes) {
    const account = local.accounts.find(a => a.fid === fid);
    if (account && !byFid.has(fid)) byFid.set(fid, account);
  }
  for (const fid of local.pendingUnmutes) byFid.delete(fid);
  const accounts = [...byFid.values()].sort((a, b) => b.mutedAt.localeCompare(a.mutedAt));
  return { accounts, pendingMutes: local.pendingMutes, pendingUnmutes: local.pendingUnmutes };
}

async function send(method: 'POST' | 'DELETE', body: MuteTarget | { fid: number }): Promise<boolean> {
  const headers = await ensureAuthHeaders('write:lists').catch(() => null);
  if (!headers) return false;
  try {
    const res = await fetch('/api/mutes', { method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
    // 4xx other than auth won't succeed on retry; drop them from pending.
    return res.ok || (res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 403 && res.status !== 429);
  } catch { return false; }
}

/** Pull the server list and replay pending local changes. */
export function syncMutes(): Promise<void> {
  if (!viewerFid) return Promise.resolve();
  if (syncing) return syncing;
  const fidAtStart = viewerFid;
  syncing = (async () => {
    try {
      const headers = await ensureAuthHeaders('read:all').catch(() => null);
      if (!headers) { syncError = 'Muted accounts are saved on this device until you sign in again.'; return; }
      const res = await fetch('/api/mutes', { cache: 'no-store', headers: { ...headers } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (viewerFid !== fidAtStart) return;
      const server: MutedAccount[] = Array.isArray(data?.accounts) ? data.accounts : [];
      update(mergeWithServer(state, server));

      const doneMutes: number[] = []; const doneUnmutes: number[] = [];
      for (const fid of state.pendingMutes) {
        const account = state.accounts.find(a => a.fid === fid);
        if (!account || await send('POST', account)) doneMutes.push(fid);
      }
      for (const fid of state.pendingUnmutes) if (await send('DELETE', { fid })) doneUnmutes.push(fid);
      if (viewerFid !== fidAtStart) return;
      update({
        ...state,
        pendingMutes: state.pendingMutes.filter(f => !doneMutes.includes(f)),
        pendingUnmutes: state.pendingUnmutes.filter(f => !doneUnmutes.includes(f)),
      });
      syncError = state.pendingMutes.length || state.pendingUnmutes.length
        ? 'Some changes are saved on this device and will sync when your session allows it.'
        : null;
    } catch {
      syncError = 'Couldn’t reach the server. Your mutes are saved on this device.';
    } finally {
      loaded = true;
      syncing = null;
      emit();
    }
  })();
  return syncing;
}

/** Point the store at the signed-in account (or the signed-out device list). */
export function initMutes(fid: number | null = getStoredFid()) {
  if (typeof window === 'undefined') return;
  if (fid === viewerFid && (loaded || syncing)) return;
  viewerFid = fid;
  state = readLocal(fid);
  loaded = !fid;
  syncError = null;
  emit();
  void syncMutes();
}

export async function muteAccount(target: MuteTarget): Promise<void> {
  if (!Number.isSafeInteger(target.fid) || target.fid <= 0 || target.fid === viewerFid) return;
  const account: MutedAccount = { ...target, username: target.username?.replace(/^@/, '') ?? null, mutedAt: new Date().toISOString() };
  update({
    accounts: [account, ...state.accounts.filter(a => a.fid !== target.fid)],
    pendingMutes: [...without(state.pendingMutes, target.fid), target.fid],
    pendingUnmutes: without(state.pendingUnmutes, target.fid),
  });
  if (!viewerFid) return;
  if (await send('POST', account)) update({ ...state, pendingMutes: without(state.pendingMutes, target.fid) });
}

export async function unmuteAccount(fid: number): Promise<void> {
  update({
    accounts: state.accounts.filter(a => a.fid !== fid),
    pendingMutes: without(state.pendingMutes, fid),
    pendingUnmutes: viewerFid ? [...without(state.pendingUnmutes, fid), fid] : [],
  });
  if (!viewerFid) return;
  if (await send('DELETE', { fid })) update({ ...state, pendingUnmutes: without(state.pendingUnmutes, fid) });
}

/** True when a cast author is muted (by FID, or by username for casts without a FID). */
export function isAuthorMuted(author: any, muted: Pick<Snapshot, 'fids' | 'usernames'>): boolean {
  if (!author || typeof author !== 'object') {
    return typeof author === 'string' && muted.usernames.has(author.replace(/^@/, '').toLowerCase());
  }
  const fid = typeof author.fid === 'string' ? Number(author.fid) : author.fid;
  if (Number.isSafeInteger(fid) && muted.fids.has(fid)) return true;
  const username = typeof author.username === 'string' ? author.username.replace(/^@/, '').toLowerCase() : null;
  return Boolean(username && muted.usernames.has(username));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === keyFor(viewerFid)) { state = readLocal(viewerFid); emit(); }
    if (event.key === 'hh_profile') initMutes();
  };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(listener); window.removeEventListener('storage', onStorage); };
}

const SERVER_SNAPSHOT = buildSnapshot();

export function useMutedAccounts(fid?: number | null) {
  useEffect(() => { initMutes(fid ?? getStoredFid()); }, [fid]);
  return useSyncExternalStore(subscribe, () => snapshot, () => SERVER_SNAPSHOT);
}

/** Current muted-accounts state (for non-React callers and tests). */
export function getMutesSnapshot(): Snapshot { return snapshot; }

/** Test-only reset. */
export function __resetMutesForTests() {
  state = EMPTY; viewerFid = null; loaded = false; syncError = null; syncing = null; listeners.clear(); emit();
}
