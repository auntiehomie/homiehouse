import { findFarcasterCastUrls, parseFarcasterCastUrl } from '@/lib/cast-links';

const HASH = '1c1c8d9292e8ff761b47b9ba3f3826c3f71c80f7';

describe('parseFarcasterCastUrl', () => {
  test('reads a Quilcast cast link as a native cast', () => {
    expect(parseFarcasterCastUrl(`https://quilcast.com/c/${HASH}`)).toEqual({ hash: HASH, username: null });
    expect(parseFarcasterCastUrl(`https://www.quilcast.com/c/0x${HASH}/`)).toEqual({ hash: `0x${HASH}`, username: null });
  });

  test('ignores other Quilcast pages and look-alike hosts', () => {
    expect(parseFarcasterCastUrl('https://quilcast.com/')).toBeNull();
    expect(parseFarcasterCastUrl('https://quilcast.com/c/abc123')).toBeNull();
    expect(parseFarcasterCastUrl(`https://quilcast.com/u/${HASH}`)).toBeNull();
    expect(parseFarcasterCastUrl(`https://notquilcast.com/c/${HASH}`)).toBeNull();
    expect(parseFarcasterCastUrl(`https://quilcast.com.evil.example/c/${HASH}`)).toBeNull();
    expect(parseFarcasterCastUrl(`javascript://quilcast.com/c/${HASH}`)).toBeNull();
  });

  test('keeps the existing farcaster.xyz and warpcast forms', () => {
    expect(parseFarcasterCastUrl('https://farcaster.xyz/~/c/0xabcdef12')).toEqual({ hash: '0xabcdef12', username: null });
    expect(parseFarcasterCastUrl('https://farcaster.xyz/alice/0xabcdef12')).toEqual({ hash: '0xabcdef12', username: 'alice' });
    expect(parseFarcasterCastUrl('https://warpcast.com/~/conversations/0xabcdef12')).toEqual({ hash: '0xabcdef12', username: null });
    expect(parseFarcasterCastUrl('https://example.com/post/123')).toBeNull();
  });
});

describe('findFarcasterCastUrls', () => {
  test('finds Quilcast links in cast text and dedupes by hash', () => {
    const text = `look https://quilcast.com/c/${HASH}. and again https://quilcast.com/c/${HASH.toUpperCase()}`;
    expect(findFarcasterCastUrls(text)).toEqual([
      { url: `https://quilcast.com/c/${HASH}`, hash: HASH, username: null },
    ]);
  });
});
