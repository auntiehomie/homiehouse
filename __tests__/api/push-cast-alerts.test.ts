import { NextRequest } from 'next/server';
import { GET, POST, DELETE } from '@/app/api/push/cast-alerts/route';
import { verifyFarcasterSignerAuth } from '@/lib/auth';
import { AuthError } from '@/lib/errors';
jest.mock('@/lib/auth', () => ({ verifyFarcasterSignerAuth: jest.fn(async () => 12) }));
jest.mock('@/lib/ratelimit', () => ({ rateLimit: jest.fn(async () => ({ success: true })) }));
const query = jest.fn();
jest.mock('@/lib/db', () => ({ getDb: () => ({ query }) }));
const req = (method: string, body?: unknown, qs = '') =>
 new NextRequest(`http://localhost/api/push/cast-alerts${qs}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
beforeEach(() => { jest.clearAllMocks(); query.mockResolvedValue({ rows: [] }); });
it('requires a session with the right scope', async () => {
 (verifyFarcasterSignerAuth as jest.Mock).mockRejectedValueOnce(new AuthError('no', 401, 'MISSING_AUTH_HEADERS'));
 expect((await POST(req('POST', { targetFid: 33 }))).status).toBe(401);
 await POST(req('POST', { targetFid: 33 }));
 expect(verifyFarcasterSignerAuth).toHaveBeenLastCalledWith(expect.anything(), 'write:profile');
 await GET(req('GET', undefined, '?target=33'));
 expect(verifyFarcasterSignerAuth).toHaveBeenLastCalledWith(expect.anything(), 'read:all');
});
it('scopes every write to the session FID and rejects self or invalid targets', async () => {
 expect((await POST(req('POST', { targetFid: 12 }))).status).toBe(400);
 expect((await POST(req('POST', { targetFid: 'x' }))).status).toBe(400);
 query.mockImplementation(async (sql: string) => ({ rows: sql.includes('INSERT INTO push_cast_alerts') ? [{ target_fid: 33 }] : [] }));
 expect((await POST(req('POST', { targetFid: 33, fid: 99 }))).status).toBe(200);
 const insert = query.mock.calls.find(args => String(args[0]).includes('INSERT INTO push_cast_alerts'));
 expect(insert?.[1]).toEqual([12, 33, 50]);
 await DELETE(req('DELETE', { targetFid: 33 }));
 expect(query).toHaveBeenLastCalledWith(expect.stringContaining('DELETE FROM push_cast_alerts'), [12, 33]);
});
it('returns 409 at the cap', async () => {
 expect((await POST(req('POST', { targetFid: 33 }))).status).toBe(409);
});
it('reports whether a target is belled', async () => {
 query.mockImplementation(async (sql: string) => ({ rows: sql.includes('COUNT') ? [{ count: 3, enabled: true }] : [] }));
 expect(await (await GET(req('GET', undefined, '?target=33'))).json()).toEqual({ enabled: true, count: 3, max: 50 });
});
