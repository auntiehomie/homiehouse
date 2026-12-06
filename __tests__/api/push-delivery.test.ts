import { NextRequest } from 'next/server';
import { GET } from '@/app/api/push/check-notifications/route';
import { fetchNotifications, fetchFeed, fetchCastsByFid } from '@/lib/hypersnap';
import { safeFetchPublicUrl } from '@/lib/safe-public-fetch';
import { verifyCronSecret } from '@/lib/auth';
const query = jest.fn();
jest.mock('@/lib/db', () => ({ getDb: () => ({ query }) }));
jest.mock('@/lib/auth', () => ({ verifyCronSecret: jest.fn() }));
jest.mock('@/lib/ratelimit', () => ({ rateLimit: jest.fn(async () => ({ success: true })) }));
jest.mock('@/lib/hypersnap', () => ({ fetchNotifications: jest.fn(), fetchFeed: jest.fn(), fetchCastsByFid: jest.fn() }));
const mutedAccountsByUser = jest.fn(async () => new Map());
jest.mock('@/lib/mutes', () => ({ mutedAccountsByUser: (...args: unknown[]) => (mutedAccountsByUser as any)(...args) }));
jest.mock('@/lib/safe-public-fetch', () => ({ safeFetchPublicUrl: jest.fn() }));
jest.mock('web-push', () => ({ __esModule: true, default: { setVapidDetails: jest.fn(), generateRequestDetails: jest.fn(() => ({ headers: {}, body: Buffer.from('encrypted') })) } }));
const sub = { id: 'device', user_fid: 12, subscription: { endpoint: 'https://push.example.org/device' }, preferences: { replies: true, mentions: true, newCasts: true }, last_notified_at: '2026-01-01', last_cast_notified_at: '2026-01-01' };
beforeEach(() => {
 jest.clearAllMocks();
 process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = 'public'; process.env.VAPID_PRIVATE_KEY = 'private';
 query.mockImplementation(async (sql: string) => ({ rows: sql.includes('SELECT id,') ? [sub] : sql.includes('RETURNING id') ? [{ id: sub.id }] : [] }));
 (fetchNotifications as jest.Mock).mockResolvedValue({ notifications: [{ type: 'reply', timestamp: '2026-01-02', cast: { hash: 'reply', text: 'Hello' } }] });
 (fetchFeed as jest.Mock).mockResolvedValue({ casts: [] });
 (safeFetchPublicUrl as jest.Mock).mockResolvedValue({ ok: true, status: 201 });
});
it('authenticates cron, fetches canonical evidence and advances to evidence timestamps only after successful delivery', async () => {
 const res = await GET(new NextRequest('http://localhost/api/push/check-notifications'));
 expect(verifyCronSecret).toHaveBeenCalled();
 expect(await res.json()).toMatchObject({ sent: 1, errors: 0 });
 expect(fetchFeed).toHaveBeenCalledWith(expect.objectContaining({ feed_type: 'following', fid: 12 }));
 const checkpoint = query.mock.calls.find(args => String(args[0]).includes('SET last_notified_at'));
 expect(checkpoint?.[1]).toContain('2026-01-02T00:00:00.000Z');
 expect(String(checkpoint?.[0])).not.toContain('last_notified_at = NOW()');
});
it('keeps watermarks unchanged on delivery failure', async () => {
 (safeFetchPublicUrl as jest.Mock).mockResolvedValue({ ok: false, status: 503 });
 const res = await GET(new NextRequest('http://localhost/api/push/check-notifications'));
 expect(await res.json()).toMatchObject({ sent: 0, errors: 1 });
 expect(query.mock.calls.some(args => String(args[0]).includes('SET last_notified_at'))).toBe(false);
});
it('removes expired subscriptions for 404 as well as 410', async () => {
 (safeFetchPublicUrl as jest.Mock).mockResolvedValue({ ok: false, status: 404 });
 await GET(new NextRequest('http://localhost/api/push/check-notifications'));
 expect(query.mock.calls.some(args => String(args[0]).includes('DELETE FROM push_subscriptions'))).toBe(true);
});
it('removes subscriptions created with a different VAPID key', async () => {
 (safeFetchPublicUrl as jest.Mock).mockResolvedValue({ ok: false, status: 400, text: async () => '{"reason":"VapidPkHashMismatch"}' });
 await GET(new NextRequest('http://localhost/api/push/check-notifications'));
 expect(query.mock.calls.some(args => String(args[0]).includes('DELETE FROM push_subscriptions'))).toBe(true);
});
it('fetches belled authors once and notifies for their new casts with all-following off', async () => {
 const quiet = { ...sub, preferences: { replies: true, mentions: true, newCasts: false } };
 query.mockImplementation(async (sql: string) => ({ rows: sql.includes('SELECT id,') ? [quiet] : sql.includes('FROM push_cast_alerts') ? [{ user_fid: 12, target_fid: 33 }] : sql.includes('RETURNING id') ? [{ id: sub.id }] : [] }));
 (fetchNotifications as jest.Mock).mockResolvedValue({ notifications: [] });
 (fetchCastsByFid as jest.Mock).mockResolvedValue([{ hash: 'belled', timestamp: '2026-01-03', text: 'hi', author: { fid: 33, username: 'pal' } }]);
 const res = await GET(new NextRequest('http://localhost/api/push/check-notifications'));
 expect(await res.json()).toMatchObject({ sent: 1, errors: 0 });
 expect(fetchFeed).not.toHaveBeenCalled();
 expect(fetchCastsByFid).toHaveBeenCalledTimes(1);
 expect(fetchCastsByFid).toHaveBeenCalledWith(33, 10);
});
it('never pushes for muted accounts, even belled ones', async () => {
 mutedAccountsByUser.mockResolvedValueOnce(new Map([[12, [{ fid: 33, username: 'pal' }, { fid: 44, username: 'spam' }]]]));
 query.mockImplementation(async (sql: string) => ({ rows: sql.includes('SELECT id,') ? [sub] : sql.includes('FROM push_cast_alerts') ? [{ user_fid: 12, target_fid: 33 }] : sql.includes('RETURNING id') ? [{ id: sub.id }] : [] }));
 (fetchNotifications as jest.Mock).mockResolvedValue({ notifications: [{ type: 'reply', timestamp: '2026-01-02', cast: { hash: 'reply', text: 'Hello', author: { fid: 44, username: 'spam' } } }] });
 (fetchCastsByFid as jest.Mock).mockResolvedValue([{ hash: 'belled', timestamp: '2026-01-03', text: 'hi', author: { fid: 33, username: 'pal' } }]);
 const res = await GET(new NextRequest('http://localhost/api/push/check-notifications'));
 expect(await res.json()).toMatchObject({ sent: 0, errors: 0 });
 expect(mutedAccountsByUser).toHaveBeenCalledWith([12]);
 expect(safeFetchPublicUrl).not.toHaveBeenCalled();
});

it('defers delivery before claiming subscriptions when mute lookup fails', async () => {
 mutedAccountsByUser.mockRejectedValueOnce(new Error('unavailable'));
 expect((await GET(new NextRequest('http://localhost/api/push/check-notifications'))).status).toBe(503);
 expect(safeFetchPublicUrl).not.toHaveBeenCalled();
 expect(query.mock.calls.some(([sql]) => /UPDATE push_subscriptions/i.test(sql))).toBe(false);
});
