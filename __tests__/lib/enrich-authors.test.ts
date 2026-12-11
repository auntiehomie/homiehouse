jest.mock("@/lib/hypersnap-user-data", () => ({
  fetchHypersnapUserData: jest.fn(),
}));
import { fetchHypersnapUserData } from "@/lib/hypersnap-user-data";
import { enrichAuthors, resetAuthorCache } from "@/lib/enrich-authors";
import { authorLabel } from "@/lib/placeholder-name";

const lookup = fetchHypersnapUserData as jest.Mock;
const native = 4294967437;

describe("enrichAuthors", () => {
  beforeEach(() => {
    lookup.mockReset();
    resetAuthorCache();
  });

  it("fills placeholder authors everywhere they appear, once per FID", async () => {
    lookup.mockResolvedValue({
      displayName: "Aunthomiethe2nd",
      pfpUrl: "https://cdn/p.jpg",
    });
    const casts = [
      {
        hash: "0x1",
        author: {
          fid: native,
          username: `fid:${native}`,
          display_name: `fid:${native}`,
        },
      },
      {
        hash: "0x2",
        author: { fid: native, username: `fid:${native}`, display_name: "" },
        parent_author: {
          fid: 3,
          username: "dwr",
          display_name: "Dan",
          pfp_url: "https://x/d.png",
        },
      },
    ];
    await enrichAuthors(casts);
    expect(casts[0].author).toMatchObject({
      display_name: "Aunthomiethe2nd",
      pfp_url: "https://cdn/p.jpg",
    });
    expect(casts[1].author.display_name).toBe("Aunthomiethe2nd");
    expect(casts[1].parent_author.display_name).toBe("Dan");
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith(native);
  });

  it("uses the cache on the next request and never overwrites real names", async () => {
    lookup.mockResolvedValue({ displayName: "From network" });
    await enrichAuthors({
      user: { fid: 7, username: "fid:7", display_name: "fid:7" },
    });
    const real = { user: { fid: 7, username: "alice", display_name: "Alice" } };
    await enrichAuthors(real);
    expect(real.user.display_name).toBe("Alice");
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it("gives up within its time budget when nodes hang", async () => {
    jest.useFakeTimers();
    lookup.mockImplementation(() => new Promise(() => {}));
    const payload = {
      author: { fid: 9, username: "fid:9", display_name: "fid:9" },
    };
    const done = enrichAuthors(payload);
    await jest.advanceTimersByTimeAsync(3_100);
    await expect(done).resolves.toBe(payload);
    expect(payload.author.display_name).toBe("fid:9");
    jest.useRealTimers();
  });
});

describe("authorLabel", () => {
  it("prefers real names, then FID, never a placeholder", () => {
    expect(authorLabel({ fid: native, display_name: "Aunthomiethe2nd" })).toBe(
      "Aunthomiethe2nd",
    );
    expect(
      authorLabel({ fid: native, display_name: "", username: `fid:${native}` }),
    ).toBe(`FID ${native}`);
    expect(authorLabel({ fid: 2, display_name: "", username: "v" })).toBe("v");
    expect(authorLabel(null)).toBe("Unknown");
  });
});
