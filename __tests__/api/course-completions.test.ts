import { NextRequest } from 'next/server';
import { GET, POST } from '@/app/api/learning-progress/courses/route';
import { getDb } from '@/lib/db';
import { verifyFarcasterSignerAuth } from '@/lib/auth';
import { recordActivity } from '@/lib/learning-streak';

jest.mock('@/lib/auth', () => ({ verifyFarcasterSignerAuth: jest.fn(async () => 123) }));
jest.mock('@/lib/db', () => ({ getDb: jest.fn() }));
jest.mock('@/lib/learning-streak', () => ({
  recordActivity: jest.fn(async () => ({ currentStreak: 2, longestStreak: 2, freezeAvailable: true })),
  getStreak: jest.fn(async () => ({ currentStreak: 2, longestStreak: 2, freezeAvailable: true })),
}));

const post = (body: unknown) => POST(new NextRequest('http://localhost/api/learning-progress/courses', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
}));

describe('/api/learning-progress/courses', () => {
  const query = jest.fn();
  beforeEach(() => {
    jest.clearAllMocks();
    (verifyFarcasterSignerAuth as jest.Mock).mockResolvedValue(123);
    query.mockResolvedValue({ rows: [{ course_id: 'wallet-basics', score: 3, total: 3, completed_at: '2026-12-09T00:00:00Z' }] });
    (getDb as jest.Mock).mockReturnValue({ query });
  });

  it('saves the best score and counts toward the streak', async () => {
    const res = await post({ courseId: 'wallet-basics', score: 3, total: 3 });
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.completions['wallet-basics']).toEqual({ score: 3, total: 3, at: '2026-12-09T00:00:00.000Z' });
    expect(body.streak.currentStreak).toBe(2);
    expect(recordActivity).toHaveBeenCalledWith(123);
    const insert = query.mock.calls.find(([sql]) => sql.includes('INSERT INTO course_completions'));
    expect(insert[0]).toContain('WHERE EXCLUDED.score');
    expect(insert[1]).toEqual([123, 'wallet-basics', 3, 3]);
  });

  it('rejects unknown courses and impossible scores', async () => {
    expect((await post({ courseId: 'not-a-course', score: 1, total: 3 })).status).toBe(400);
    expect((await post({ courseId: 'wallet-basics', score: 4, total: 3 })).status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it('only shows your own completions', async () => {
    const res = await GET(new NextRequest('http://localhost/api/learning-progress/courses?fid=999'));
    expect(res.status).toBe(403);
  });
});
