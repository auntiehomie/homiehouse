import { pickTrendingCasts } from '@/components/TrendingCastList';
import { CURATED_CURRICULUM, nextCuratedLesson } from '@/lib/curated-curriculum';

describe('pickTrendingCasts', () => {
  const cast = (hash: string, text = 'A real cast with enough words to show', author: any = { username: 'alice' }) => ({ hash, text, author });

  it('keeps real casts up to the limit, without the current cast or duplicates', () => {
    const out = pickTrendingCasts([cast('0x1'), cast('0x2'), cast('0x2'), cast('0xAB'), cast('0x3')], { limit: 2, excludeHash: '0xab' });
    expect(out.map(c => c.hash)).toEqual(['0x1', '0x2']);
    expect(pickTrendingCasts([cast('0xab'), cast('0x9')], { limit: 5, excludeHash: '0xAB' }).map(c => c.hash)).toEqual(['0x9']);
  });

  it('drops empty, very short and authorless casts, and bad input', () => {
    expect(pickTrendingCasts([cast('0x1', 'gm'), cast('0x2', 'Long enough text for a newcomer', {}), { text: 'no hash at all, still long' }], { limit: 5 })).toEqual([]);
    expect(pickTrendingCasts(null, { limit: 5 })).toEqual([]);
  });
});

describe('nextCuratedLesson', () => {
  it('suggests a different course in the same series for every curated course', () => {
    for (const { module } of CURATED_CURRICULUM) {
      const next = nextCuratedLesson(module.id);
      expect(next).toBeDefined();
      expect(next!.module.id).not.toBe(module.id);
      expect(next!.module.tags.includes('network-states')).toBe(module.tags.includes('network-states'));
    }
  });

  it('starts newcomers on wallet-basics and moves forward from it', () => {
    expect(CURATED_CURRICULUM.some(({ module }) => module.id === 'wallet-basics')).toBe(true);
    const ids = CURATED_CURRICULUM.map(({ module }) => module.id);
    const next = nextCuratedLesson('wallet-basics')!;
    expect(ids.indexOf(next.module.id)).toBeGreaterThan(ids.indexOf('wallet-basics'));
    expect(nextCuratedLesson('does-not-exist')).toBeUndefined();
  });
});
