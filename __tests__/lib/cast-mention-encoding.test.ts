import { activeMentionAt, encodeCastMentions, findMentionUsernames, MAX_CAST_MENTIONS } from '@/lib/cast-mention-encoding';
import { castTextWithMentions } from '@/lib/cast-mentions';


const directory: Record<string, number> = { alice: 1, bob: 2, 'carol.eth': 3 };
const resolve = async (name: string) => directory[name] ?? null;

describe('encodeCastMentions', () => {
  it('strips resolved mentions and records UTF-8 byte positions', async () => {
    const out = await encodeCastMentions('hey @alice and @bob!', resolve);
    expect(out).toEqual({ text: 'hey  and !', mentions: [1, 2], mentionsPositions: [4, 9] });
  });

  it('counts multi-byte characters as bytes', async () => {
    const out = await encodeCastMentions('🔥 @alice', resolve);
    expect(out.text).toBe('🔥 ');
    expect(out.mentionsPositions).toEqual([5]);
  });

  it('round-trips through the read-side re-insertion', async () => {
    const original = '@alice 🔥 cc @carol.eth, @bob.';
    const out = await encodeCastMentions(original, resolve);
    const profiles = out.mentions.map((fid) => ({ fid, username: Object.keys(directory).find((k) => directory[k] === fid) }));
    expect(castTextWithMentions({ text: out.text, mentioned_profiles: profiles, mentions_positions: out.mentionsPositions })).toBe(original);
  });

  it('is case-insensitive and keeps unknown names as text', async () => {
    const out = await encodeCastMentions('@Alice @nobody', resolve);
    expect(out).toEqual({ text: ' @nobody', mentions: [1], mentionsPositions: [0] });
  });

  it('ignores emails and keeps going when a lookup throws', async () => {
    const out = await encodeCastMentions('me@alice.com @bob @alice', async (name) => {
      if (name === 'alice') throw new Error('node down');
      return directory[name];
    });
    expect(out).toEqual({ text: 'me@alice.com  @alice', mentions: [2], mentionsPositions: [13] });
  });

  it('caps mentions at the protocol limit', async () => {
    const text = Array.from({ length: MAX_CAST_MENTIONS + 2 }, () => '@alice').join(' ');
    const out = await encodeCastMentions(text, resolve);
    expect(out.mentions).toHaveLength(MAX_CAST_MENTIONS);
    expect(out.text.endsWith(' @alice @alice')).toBe(true);
  });

  it('returns text untouched when there are no mentions', async () => {
    expect(await encodeCastMentions('just vibes', resolve)).toEqual({ text: 'just vibes', mentions: [], mentionsPositions: [] });
    expect(findMentionUsernames('a@b.c')).toEqual([]);
  });
});

describe('activeMentionAt', () => {
  it('finds the mention being typed at the cursor', () => {
    expect(activeMentionAt('hi @al', 6)).toEqual({ query: 'al', start: 3 });
    expect(activeMentionAt('@', 1)).toEqual({ query: '', start: 0 });
  });

  it('ignores finished mentions and emails', () => {
    expect(activeMentionAt('hi @alice ', 10)).toBeNull();
    expect(activeMentionAt('me@ex', 5)).toBeNull();
  });
});
