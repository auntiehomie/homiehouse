import {
  eventsFromNotifications, eventsFromOwnCasts, eventsFromReactions, fetchCircleFeed, scoreCircle, toMs,
} from '@/lib/interaction-circle';
import { fetchUserCastsPage } from '@/lib/hypersnap';

jest.mock('@/lib/hypersnap', () => ({
  fetchUserCastsPage: jest.fn(), fetchNotifications: jest.fn(), hypersnapFetch: jest.fn(),
}));
const casts = fetchUserCastsPage as jest.Mock;
const NOW = Date.parse('2026-12-02T12:00:00Z');
const iso = (daysAgo: number) => new Date(NOW - daysAgo * 86_400_000).toISOString();

describe('toMs', () => {
  it('handles ISO, unix ms, unix seconds and Farcaster-epoch seconds', () => {
    expect(toMs('2026-12-02T12:00:00Z')).toBe(NOW);
    expect(toMs(NOW)).toBe(NOW);
    expect(toMs(NOW / 1000)).toBe(NOW);
    expect(toMs(100)).toBe(1_609_459_200_000 + 100_000);
    expect(toMs('nope')).toBeNull();
  });
});

describe('event extraction', () => {
  it('reads replies, mentions and quotes from the viewer casts', () => {
    const events = eventsFromOwnCasts([
      { timestamp: iso(1), parent_author: { fid: 2 }, mentioned_profiles: [{ fid: 3 }], mentions: [3, 4], embeds: [{ cast: { author: { fid: 5 } } }] },
    ]);
    expect(events.map(e => `${e.kind}:${e.fid}`).sort()).toEqual(['mentioned:3', 'mentioned:4', 'quoted:5', 'replied:2']);
  });
  it('reads hub reaction targets in camel or snake case', () => {
    const events = eventsFromReactions([
      { data: { timestamp: 100, reactionBody: { targetCastId: { fid: 7, hash: '0x1' } } } },
      { data: { reaction_body: { target_cast_id: { fid: '8' } } } },
      { data: { reactionBody: { targetUrl: 'https://x' } } },
    ], 'liked');
    expect(events.map(e => e.fid)).toEqual([7, 8]);
  });
  it('reads inbound notifications', () => {
    const events = eventsFromNotifications([
      { type: 'reply', cast: { author: { fid: 9 } } },
      { type: 'likes', reactions: [{ user: { fid: 10 } }, { user: { fid: 11 } }] },
      { type: 'follows', follows: [{ user: { fid: 12 } }] },
    ]);
    expect(events.map(e => `${e.kind}:${e.fid}`)).toEqual(['replied_to_you:9', 'liked_yours:10', 'liked_yours:11']);
  });
});

describe('scoreCircle', () => {
  it('excludes the viewer, decays old interactions and boosts reciprocity', () => {
    const members = scoreCircle([
      { fid: 1, kind: 'replied', at: NOW },
      { fid: 2, kind: 'replied', at: NOW - 90 * 86_400_000 },
      { fid: 3, kind: 'liked', at: NOW },
      { fid: 3, kind: 'replied_to_you', at: NOW },
      { fid: 99, kind: 'replied', at: NOW },
    ], 99, NOW);
    expect(members.map(m => m.fid)).toEqual([3, 1, 2]);
    expect(members[0].score).toBeCloseTo((1 + 3) * 1.5);
  });
});

describe('fetchCircleFeed', () => {
  it('merges member casts chronologically, labels them and paginates by timestamp', async () => {
    casts.mockImplementation(async (fid: number) => ({
      casts: [0, 1, 2].map(i => ({ hash: `${fid}-${i}`, timestamp: iso(fid + i * 10), author: { fid } })),
    }));
    const members = [{ fid: 1, score: 5, counts: { replied: 2 } }, { fid: 2, score: 3, counts: { liked_yours: 1 } }];
    const first = await fetchCircleFeed(members, { limit: 4 });
    expect(first.casts.map(c => c.hash)).toEqual(['1-0', '2-0', '1-1', '2-1']);
    expect(first.casts[0].community_ranking.reasons[0]).toContain('#1');
    expect(first.casts[1].community_ranking.reasons[1]).toContain('they liked your cast');
    expect(first.cursor).toMatch(/^circle:\d+$/);
    const second = await fetchCircleFeed(members, { limit: 4, cursor: first.cursor });
    expect(second.casts.map(c => c.hash)).toEqual(['1-2', '2-2']);
    expect(second.cursor).toBeNull();
    expect(casts).toHaveBeenCalledTimes(2);
  });
  it('drops casts from non-members and survives member fetch failures', async () => {
    casts.mockReset();
    casts.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce({ casts: [{ hash: 'x', timestamp: iso(1), author: { fid: 50 } }, { hash: 'y', timestamp: iso(1), author: { fid: 102 } }] });
    const result = await fetchCircleFeed([{ fid: 101, score: 1, counts: {} }, { fid: 102, score: 1, counts: {} }]);
    expect(result.casts.map(c => c.hash)).toEqual(['y']);
  });
});
