import { NextRequest } from 'next/server';
import { DELETE, GET, POST } from '@/app/api/mutes/route';
import { getSql } from '@/lib/db';
import { verifyFarcasterSignerAuth } from '@/lib/auth';
import { AuthError } from '@/lib/errors';
import { parseMutedAccountInput } from '@/lib/mutes';

const mockSql = jest.fn();
jest.mock('@/lib/db', () => ({ getSql: jest.fn(() => mockSql) }));
jest.mock('@/lib/ratelimit', () => ({ rateLimit: jest.fn(async () => ({ success: true })) }));
jest.mock('@/lib/auth', () => ({ verifyFarcasterSignerAuth: jest.fn(async () => 123) }));

const auth = verifyFarcasterSignerAuth as jest.Mock;
const req = (method: string, body?: unknown) => new NextRequest('http://localhost/api/mutes', {
  method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
});
const row = { muted_fid: 456, username: 'alice', display_name: 'Alice', pfp_url: null, muted_at: '2026-12-02T20:00:00Z' };

beforeEach(() => {
  mockSql.mockReset();
  mockSql.mockResolvedValue([]);
  auth.mockReset();
  auth.mockResolvedValue(123);
  (getSql as jest.Mock).mockReturnValue(mockSql);
});

it('lists the signed-in user\'s muted accounts with a read session', async () => {
  mockSql.mockResolvedValueOnce([]).mockResolvedValueOnce([row]);
  const res = await GET(req('GET'));
  expect(res.status).toBe(200);
  expect(auth).toHaveBeenCalledWith(expect.anything(), 'read:all');
  await expect(res.json()).resolves.toEqual({ accounts: [{ fid: 456, username: 'alice', displayName: 'Alice', pfpUrl: null, mutedAt: '2026-12-02T20:00:00.000Z' }] });
});

it('mutes an account for the authenticated FID only', async () => {
  mockSql.mockImplementation(async (strings: TemplateStringsArray) => {
    const text = strings.join('?');
    if (text.includes('COUNT(*)')) return [{ n: 0 }];
    if (text.includes('INSERT INTO muted_accounts')) return [row];
    return [];
  });
  const res = await POST(req('POST', { fid: 456, username: '@alice', displayName: 'Alice' }));
  expect(res.status).toBe(200);
  expect(auth).toHaveBeenCalledWith(expect.anything(), 'write:lists');
  const insert = mockSql.mock.calls.find(([s]) => s.join('?').includes('INSERT INTO muted_accounts'));
  expect(insert?.slice(1, 4)).toEqual([123, 456, 'alice']);
});

it('rejects invalid FIDs, self-mutes and full lists', async () => {
  expect((await POST(req('POST', { fid: 'abc' }))).status).toBe(400);
  expect((await POST(req('POST', { fid: 123 }))).status).toBe(400);
  mockSql.mockImplementation(async (strings: TemplateStringsArray) => strings.join('?').includes('COUNT(*)') ? [{ n: 1000 }] : []);
  expect((await POST(req('POST', { fid: 789 }))).status).toBe(409);
});

it('unmutes', async () => {
  const res = await DELETE(req('DELETE', { fid: 456 }));
  expect(res.status).toBe(200);
  const del = mockSql.mock.calls.find(([s]) => s.join('?').includes('DELETE FROM muted_accounts'));
  expect(del?.slice(1)).toEqual([123, 456]);
});

it('returns auth errors without touching the database', async () => {
  auth.mockRejectedValueOnce(new AuthError('Missing x-session-token header', 401, 'MISSING_AUTH_HEADERS'));
  expect((await GET(req('GET'))).status).toBe(401);
  expect(mockSql).not.toHaveBeenCalled();
});

it('sanitizes account input', () => {
  expect(parseMutedAccountInput({ fid: '42', username: '@bob', pfpUrl: 'javascript:alert(1)' })).toEqual({ fid: 42, username: 'bob', displayName: null, pfpUrl: null });
  expect(parseMutedAccountInput({ fid: -1 })).toBeNull();
});
