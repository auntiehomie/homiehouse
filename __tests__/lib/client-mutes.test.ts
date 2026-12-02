import { __resetMutesForTests, getMutesSnapshot, initMutes, isAuthorMuted, mergeWithServer, muteAccount, syncMutes, unmuteAccount } from '@/lib/client-mutes';
import { ensureAuthHeaders } from '@/lib/client-auth';

// Minimal browser globals: the store only needs localStorage and window events.
const store = new Map<string, string>();
(global as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, String(v)); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => store.clear(),
};
(global as any).window = { addEventListener: jest.fn(), removeEventListener: jest.fn() };

jest.mock('@/lib/client-auth', () => ({ ensureAuthHeaders: jest.fn(async () => ({ 'x-session-token': 't' })), getStoredFid: jest.fn(() => 1) }));
const authHeaders = ensureAuthHeaders as jest.Mock;
const fetchMock = jest.fn();
(global as any).fetch = fetchMock;
const ok = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: async () => body });
const acct = (fid: number, username: string, mutedAt = '2026-12-01T00:00:00.000Z') => ({ fid, username, displayName: null, pfpUrl: null, mutedAt });

beforeEach(() => {
  __resetMutesForTests();
  localStorage.clear();
  fetchMock.mockReset();
  authHeaders.mockReset();
  authHeaders.mockResolvedValue({ 'x-session-token': 't' });
});

it('matches authors by FID, or by username when there is no FID', () => {
  const muted = { fids: new Set([7]), usernames: new Set(['bob']) };
  expect(isAuthorMuted({ fid: 7, username: 'renamed' }, muted)).toBe(true);
  expect(isAuthorMuted({ fid: '7' }, muted)).toBe(true);
  expect(isAuthorMuted({ username: '@Bob' }, muted)).toBe(true);
  expect(isAuthorMuted('bob', muted)).toBe(true);
  expect(isAuthorMuted({ fid: 8, username: 'carol' }, muted)).toBe(false);
  expect(isAuthorMuted(null, muted)).toBe(false);
});

it('keeps unsynced local changes when merging the server list', () => {
  const merged = mergeWithServer(
    { accounts: [acct(2, 'b', '2026-12-02T00:00:00.000Z'), acct(3, 'c')], pendingMutes: [2], pendingUnmutes: [3] },
    [acct(3, 'c'), acct(4, 'd')],
  );
  expect(merged.accounts.map(a => a.fid)).toEqual([2, 4]);
});

it('persists a mute locally right away and saves it to the server', async () => {
  fetchMock.mockImplementation((_url: string, init?: RequestInit) => ok(init?.method ? {} : { accounts: [] }));
  initMutes(1);
  await syncMutes();
  await muteAccount({ fid: 9, username: '@spam', displayName: 'Spam', pfpUrl: null });

  const stored = JSON.parse(localStorage.getItem('hh_muted_accounts:1')!);
  expect(stored.accounts.map((a: any) => a.username)).toEqual(['spam']);
  expect(stored.pendingMutes).toEqual([]);
  expect(fetchMock).toHaveBeenCalledWith('/api/mutes', expect.objectContaining({ method: 'POST' }));

  // A reload reads the persisted list before the server responds.
  __resetMutesForTests();
  fetchMock.mockImplementation(() => new Promise(() => {}));
  initMutes(1);
  expect(getMutesSnapshot().fids.has(9)).toBe(true);
});

it('keeps a mute made without a write session and replays it on the next sync', async () => {
  fetchMock.mockImplementation((_url: string, init?: RequestInit) => ok(init?.method ? {} : { accounts: [] }));
  initMutes(1);
  await syncMutes();
  authHeaders.mockResolvedValue(null);
  await muteAccount({ fid: 9, username: 'spam', displayName: null, pfpUrl: null });
  expect(JSON.parse(localStorage.getItem('hh_muted_accounts:1')!).pendingMutes).toEqual([9]);

  // Server doesn't know about it yet; the next sync must not drop it, and must push it.
  authHeaders.mockResolvedValue({ 'x-session-token': 't' });
  await syncMutes();
  const stored = JSON.parse(localStorage.getItem('hh_muted_accounts:1')!);
  expect(stored.accounts.map((a: any) => a.fid)).toEqual([9]);
  expect(stored.pendingMutes).toEqual([]);
  expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
});

it('loads mutes from the server on a new device, then unmutes', async () => {
  fetchMock.mockImplementation((_url: string, init?: RequestInit) => ok(init?.method ? {} : { accounts: [acct(5, 'e')] }));
  initMutes(1);
  await syncMutes();
  expect(getMutesSnapshot().fids.has(5)).toBe(true);
  expect(getMutesSnapshot().usernames.has('e')).toBe(true);
  await unmuteAccount(5);
  expect(getMutesSnapshot().accounts).toEqual([]);
  expect(JSON.parse(localStorage.getItem('hh_muted_accounts:1')!).pendingUnmutes).toEqual([]);
  expect(fetchMock).toHaveBeenCalledWith('/api/mutes', expect.objectContaining({ method: 'DELETE', body: JSON.stringify({ fid: 5 }) }));
});

it('never lets you mute yourself', async () => {
  fetchMock.mockImplementation(() => ok({ accounts: [] }));
  initMutes(1);
  await muteAccount({ fid: 1, username: 'me', displayName: null, pfpUrl: null });
  expect(JSON.parse(localStorage.getItem('hh_muted_accounts:1') || '{"accounts":[]}').accounts).toEqual([]);
});
