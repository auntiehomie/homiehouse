import { NextRequest } from 'next/server';
import { DELETE } from '@/app/api/my-data/route';
import { getDb } from '@/lib/db';
import { verifyFarcasterSignerAuth } from '@/lib/auth';

jest.mock('@/lib/auth', () => ({ verifyFarcasterSignerAuth: jest.fn(async () => 7) }));
jest.mock('@/lib/db', () => ({ getDb: jest.fn() }));
jest.mock('@/lib/ratelimit', () => ({ rateLimit: jest.fn(async () => ({ success: true })) }));

const del = (body: unknown) => DELETE(new NextRequest('http://localhost/api/my-data', {
  method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
}));

describe('DELETE /api/my-data', () => {
  const query = jest.fn();
  beforeEach(() => {
    jest.clearAllMocks();
    (verifyFarcasterSignerAuth as jest.Mock).mockResolvedValue(7);
    query.mockImplementation(async (text: string) =>
      text.startsWith('SELECT to_regclass') ? { rows: [{ name: 'x' }] } : { rows: [], rowCount: 1 });
    (getDb as jest.Mock).mockReturnValue({ query });
  });

  it('requires the typed confirmation', async () => {
    const res = await del({ confirm: 'yes' });
    expect(res.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it('erases data and opts out of bot memory', async () => {
    const res = await del({ confirm: 'Delete my data' });
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.kept).toContain('HH2 earned');
    const sql = query.mock.calls.map(([text]) => text);
    expect(sql.some(text => text.startsWith('DELETE FROM agent_user_memory'))).toBe(true);
    expect(sql.some(text => text.startsWith('INSERT INTO agent_memory_optouts'))).toBe(true);
  });
});
