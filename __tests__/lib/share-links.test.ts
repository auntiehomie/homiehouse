import { withUtm } from '@/lib/share-links';

describe('withUtm', () => {
  it('tags HomieHouse links on either domain', () => {
    const url = new URL(withUtm('https://homiehouse.app/cast/0xabc', 'cast', { source: 'copy_link' }));
    expect(url.searchParams.get('utm_source')).toBe('copy_link');
    expect(url.searchParams.get('utm_medium')).toBe('share');
    expect(url.searchParams.get('utm_campaign')).toBe('cast');
    expect(new URL(withUtm('https://homiehouse.lol/learn/library/x', 'course', { content: 'x' })).searchParams.get('utm_content')).toBe('x');
  });

  it('keeps existing query params and fragments', () => {
    const url = new URL(withUtm('https://homiehouse.app/learn?track=ai#top', 'course'));
    expect(url.searchParams.get('track')).toBe('ai');
    expect(url.hash).toBe('#top');
  });

  it('leaves other sites, existing UTM tags and invalid URLs alone', () => {
    expect(withUtm('https://warpcast.com/~/conversations/0x1', 'cast')).toBe('https://warpcast.com/~/conversations/0x1');
    const tagged = 'https://homiehouse.app/learn?utm_source=x';
    expect(withUtm(tagged, 'course')).toBe(tagged);
    expect(withUtm('/learn', 'course')).toBe('/learn');
  });

  it('accepts the current host (previews, custom domains)', () => {
    expect(withUtm('https://preview.vercel.app/cast/0x1', 'cast', { host: 'preview.vercel.app' })).toContain('utm_campaign=cast');
    expect(withUtm('https://preview.vercel.app/cast/0x1', 'cast')).toBe('https://preview.vercel.app/cast/0x1');
  });
});
