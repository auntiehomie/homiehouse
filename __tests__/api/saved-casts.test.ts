import { NextRequest } from 'next/server';
import { DELETE, GET, POST } from '@/app/api/saved-casts/route';
import { sql } from '@/lib/db';
import { ensureSavedCastTables } from '@/lib/saved-casts-schema';
import { findOrCreateUserIdForFid } from '@/lib/saved-casts-user';

jest.mock('@/lib/db', () => ({ sql: jest.fn() }));
jest.mock('@/lib/ratelimit', () => ({ rateLimit: jest.fn(() => ({ success: true })) }));
jest.mock('@/lib/auth', () => ({ verifyFarcasterSignerAuth: jest.fn(async () => 123) }));
jest.mock('@/lib/saved-casts-schema', () => ({
  ...jest.requireActual('@/lib/saved-casts-schema'),
  ensureSavedCastTables: jest.fn(async () => undefined),
}));
jest.mock('@/lib/saved-casts-user', () => ({ findOrCreateUserIdForFid: jest.fn(async () => 7) }));

const mockSql = sql as jest.Mock;
const mockEnsure = ensureSavedCastTables as jest.Mock;
const mockFindUser = findOrCreateUserIdForFid as jest.Mock;
const request = (url: string, init?: RequestInit) => new NextRequest(`http://localhost${url}`, init);

describe('/api/saved-casts', () => {
  beforeEach(() => jest.clearAllMocks());

  it('lists saved casts for a fid', async () => {
    mockSql.mockResolvedValueOnce([{ id: 1, cast_hash: '0xabc' }]);
    const response = await GET(request('/api/saved-casts?fid=123'));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ casts: [{ id: 1, cast_hash: '0xabc' }] });
  });

  it('saves a cast and returns its id', async () => {
    mockSql.mockResolvedValueOnce([{ id: 42 }]);
    const response = await POST(request('/api/saved-casts', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fid: 123, cast_hash: '0xabc', embeds: [] }),
    }));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ saved: true, id: 42 });
  });

  it('deletes a saved cast', async () => {
    mockSql.mockResolvedValueOnce([]);
    const response = await DELETE(request('/api/saved-casts', {
      method: 'DELETE', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fid: 123, cast_hash: '0xabc' }),
    }));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ deleted: true });
  });

  it('rejects attempts to read another FID\'s saved casts', async () => {
    expect((await GET(request('/api/saved-casts?fid=456'))).status).toBe(403);
  });

  it('rejects attempts to save for another FID', async () => {
    const response = await POST(request('/api/saved-casts', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fid: 456, cast_hash: '0xabc' }),
    }));
    expect(response.status).toBe(403);
  });

  it('rejects a delete with no cast hash', async () => {
    const response = await DELETE(request('/api/saved-casts', {
      method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fid: 123 }),
    }));
    expect(response.status).toBe(400);
  });

  it('returns a database error when listing fails', async () => {
    mockSql.mockRejectedValueOnce(new Error('database unavailable'));
    const response = await GET(request('/api/saved-casts?fid=123'));
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: 'Database error' });
  });

  it('creates the tables before saving a cast', async () => {
    mockSql.mockResolvedValueOnce([{ id: 42 }]);
    await POST(request('/api/saved-casts', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fid: 123, cast_hash: '0xabc' }),
    }));
    expect(mockEnsure).toHaveBeenCalled();
  });

  it('saves under the user row found for the authenticated fid', async () => {
    mockSql.mockResolvedValueOnce([{ id: 42 }]);
    await POST(request('/api/saved-casts', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fid: 123, cast_hash: '0xabc' }),
    }));
    expect(mockFindUser).toHaveBeenCalledWith(123);
    expect(mockSql.mock.calls[0]).toContain(7);
  });

  it('answers 404 when no user row can be found or made', async () => {
    mockFindUser.mockResolvedValueOnce(null);
    const response = await POST(request('/api/saved-casts', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fid: 123, cast_hash: '0xabc' }),
    }));
    expect(response.status).toBe(404);
    expect(mockSql).not.toHaveBeenCalled();
  });

  it('lists nothing instead of failing when the table does not exist yet', async () => {
    mockEnsure.mockRejectedValueOnce(new Error('permission denied'));
    mockSql.mockRejectedValueOnce(Object.assign(new Error('relation "saved_casts" does not exist'), { code: '42P01' }));
    const response = await GET(request('/api/saved-casts?fid=123'));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ casts: [] });
  });
});
