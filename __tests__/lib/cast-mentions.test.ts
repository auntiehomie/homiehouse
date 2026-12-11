import { castTextWithMentions, withMentionText } from "@/lib/cast-mentions";

describe("castTextWithMentions", () => {
  it("re-inserts a leading mention from Hypersnap zero-width ranges", () => {
    const cast = {
      text: ", welcome to the wider Farcaster! 🎉",
      mentioned_profiles: [{ fid: 42, username: "alice" }],
      mentioned_profiles_ranges: [{ start: 0, end: 0 }],
    };
    expect(castTextWithMentions(cast)).toBe(
      "@alice, welcome to the wider Farcaster! 🎉",
    );
  });

  it("uses UTF-8 byte offsets so emoji before a mention do not shift it", () => {
    // "🎉 hi " is 4 + 4 = 8 bytes
    const cast = {
      text: "🎉 hi  and  !",
      mentioned_profiles: [
        { fid: 1, username: "bob" },
        { fid: 2, username: "carol" },
      ],
      mentioned_profiles_ranges: [
        { start: 8, end: 8 },
        { start: 13, end: 13 },
      ],
    };
    expect(castTextWithMentions(cast)).toBe("🎉 hi @bob and @carol !");
  });

  it("supports the same profile mentioned twice", () => {
    const cast = {
      text: " and ",
      mentioned_profiles: [
        { fid: 1, username: "bob" },
        { fid: 1, username: "bob" },
      ],
      mentioned_profiles_ranges: [
        { start: 0, end: 0 },
        { start: 5, end: 5 },
      ],
    };
    expect(castTextWithMentions(cast)).toBe("@bob and @bob");
  });

  it("supports raw protocol fields (mentions + mentions_positions)", () => {
    const cast = { text: "gm ", mentions: [99], mentions_positions: [3] };
    expect(castTextWithMentions(cast)).toBe("gm @fid:99");
  });

  it("leaves Neynar-style text that already contains the mention unchanged", () => {
    const cast = {
      text: "@alice welcome",
      mentioned_profiles: [{ fid: 42, username: "alice" }],
      mentioned_profiles_ranges: [{ start: 0, end: 6 }],
    };
    expect(castTextWithMentions(cast)).toBe("@alice welcome");
  });

  it("does not double-insert when text already has the mention at that spot", () => {
    const cast = {
      text: "@alice hi",
      mentioned_profiles: [{ fid: 42, username: "alice" }],
      mentioned_profiles_ranges: [{ start: 0, end: 0 }],
    };
    expect(castTextWithMentions(cast)).toBe("@alice hi");
  });

  it("ignores out-of-range positions and handles casts without mentions", () => {
    expect(
      castTextWithMentions({
        text: "hi",
        mentioned_profiles: [{ username: "x" }],
        mentioned_profiles_ranges: [{ start: 50, end: 50 }],
      }),
    ).toBe("hi");
    expect(castTextWithMentions({ text: "plain" })).toBe("plain");
    expect(castTextWithMentions(null)).toBe("");
  });

  it("withMentionText returns the same object when nothing changes", () => {
    const cast = { text: "plain" };
    expect(withMentionText(cast)).toBe(cast);
    expect(
      withMentionText({
        text: " hi",
        mentions: [5],
        mentions_positions: [0],
        mentioned_profiles: [{ fid: 5, username: "z" }],
      }).text,
    ).toBe("@z hi");
  });
});

describe("display names for @fid mentions", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { castDisplayText, mentionNames } = require("@/lib/cast-mentions");
  const cast = {
    text: "If yall wonder who  is, it is me",
    mentions: [4294967437],
    mentions_positions: [19],
    mentioned_profiles: [
      {
        fid: 4294967437,
        username: "fid:4294967437",
        display_name: "aunthomiethe2nd",
      },
    ],
  };

  it("maps FIDs to real display names only", () => {
    expect(mentionNames(cast)).toEqual({ "4294967437": "aunthomiethe2nd" });
    expect(
      mentionNames({ mentioned_profiles: [{ fid: 5, display_name: "fid:5" }] }),
    ).toEqual({});
  });

  it("uses the display name in plain-text previews", () => {
    expect(castDisplayText(cast)).toBe(
      "If yall wonder who @aunthomiethe2nd is, it is me",
    );
  });
});
