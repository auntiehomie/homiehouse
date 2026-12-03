import { filterMutedNotifications, isAuthorMuted, muteSetsFrom } from '@/lib/mute-filter';

const muted = muteSetsFrom([{ fid: 9, username: 'Spam' }]);
const user = (fid: number, username = `u${fid}`) => ({ fid, username });

it('builds case-insensitive username sets', () => {
  expect(isAuthorMuted({ username: '@spam' }, muted)).toBe(true);
  expect(isAuthorMuted({ fid: 9 }, muted)).toBe(true);
  expect(isAuthorMuted({ fid: 10 }, muted)).toBe(false);
});

it('drops replies, mentions and quotes from muted authors', () => {
  const list = [
    { type: 'reply', cast: { hash: 'a', author: user(9) } },
    { type: 'mention', cast: { hash: 'b', author: user(9) } },
    { type: 'quote', cast: { hash: 'c', author: user(9) } },
    { type: 'reply', cast: { hash: 'd', author: user(2) } },
  ];
  expect(filterMutedNotifications(list, muted).map(n => n.cast.hash)).toEqual(['d']);
});

it('keeps other people in grouped likes and fixes the count and headline actor', () => {
  const [grouped] = filterMutedNotifications([
    { type: 'likes', actor: user(9), actors: [user(9), user(2), user(3)], actorCount: 5, cast: { author: user(1) } },
  ], muted) as any[];
  expect(grouped.actors.map((a: any) => a.fid)).toEqual([2, 3]);
  expect(grouped.actorCount).toBe(4);
  expect(grouped.actor.fid).toBe(2);
});

it('handles raw Hypersnap reaction and follow groups', () => {
  const out = filterMutedNotifications([
    { type: 'likes', reactions: [{ user: user(9) }], cast: { author: user(1) } },
    { type: 'follows', follows: [{ user: user(9) }, { user: user(4) }] },
  ], muted) as any[];
  expect(out).toHaveLength(1);
  expect(out[0].follows.map((f: any) => f.user.fid)).toEqual([4]);
});

it('drops single-actor notifications from a muted person and leaves the list alone with no mutes', () => {
  const list = [{ type: 'follow', user: user(9) }, { type: 'recast', actor: user(2), cast: { author: user(1) } }];
  expect(filterMutedNotifications(list, muted)).toEqual([list[1]]);
  expect(filterMutedNotifications(list, muteSetsFrom([]))).toBe(list);
});

it('does not drop likes on your own cast just because the cast author is you', () => {
  const list = [{ type: 'likes', actors: [user(2)], cast: { author: user(9) } }];
  expect(filterMutedNotifications(list, muted)).toHaveLength(1);
});
