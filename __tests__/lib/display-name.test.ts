const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  },
  window: Object.assign(globalThis, { dispatchEvent: jest.fn() }),
});
jest.mock("@/lib/client-auth", () => ({
  getStoredSignerKey: jest.fn(() => "aa".repeat(32)),
}));
jest.mock("@/lib/profile-publish", () => ({ publishDisplayName: jest.fn() }));
import { publishDisplayName } from "@/lib/profile-publish";
import {
  getPendingDisplayName,
  isPlaceholderName,
  pickDisplayName,
  retryPendingDisplayName,
  saveDisplayName,
} from "@/lib/display-name";

const fid = 4294967437;
const publish = publishDisplayName as jest.Mock;

describe("display names", () => {
  beforeEach(() => {
    localStorage.clear();
    publish.mockReset();
    localStorage.setItem(
      "hh_profile",
      JSON.stringify({ fid, username: "", displayName: "" }),
    );
  });

  it.each([
    "",
    "  ",
    "fid:4294967437",
    "FID 4294967437",
    "user_4294967437",
    "!4294967437",
    "4294967437",
    "Unknown User",
  ])("treats %p as a placeholder", (name) =>
    expect(isPlaceholderName(name, fid)).toBe(true),
  );
  it.each(["Aunthomiethe2nd", "Little Bean", "Agent 47", "fidget"])(
    "keeps %p as a real name",
    (name) => {
      expect(isPlaceholderName(name, fid)).toBe(false);
    },
  );

  it("never lets a placeholder from the network replace a chosen name", () => {
    expect(
      pickDisplayName(
        fid,
        "fid:4294967437",
        "fid:4294967437",
        null,
        "Aunthomiethe2nd",
      ),
    ).toBe("Aunthomiethe2nd");
    expect(
      pickDisplayName(fid, "Published Name", "fid:4294967437", null, "Old"),
    ).toBe("Published Name");
    expect(pickDisplayName(fid, "fid:4294967437", undefined)).toBe("");
  });

  it("keeps a name pending when publishing fails, shows it locally, and clears it once a retry succeeds", async () => {
    publish.mockResolvedValueOnce({
      ok: false,
      error: "HomieHouse could not start a posting session yet.",
    });
    const first = await saveDisplayName(fid, " Aunthomiethe2nd ");
    expect(first.ok).toBe(false);
    expect(getPendingDisplayName(fid)).toBe("Aunthomiethe2nd");
    expect(JSON.parse(localStorage.getItem("hh_profile")!).displayName).toBe(
      "Aunthomiethe2nd",
    );

    publish.mockResolvedValueOnce({ ok: true });
    await expect(retryPendingDisplayName(fid)).resolves.toBe(true);
    expect(publish).toHaveBeenLastCalledWith(
      fid,
      "Aunthomiethe2nd",
      "aa".repeat(32),
    );
    expect(getPendingDisplayName(fid)).toBeNull();
  });

  it("backs off between automatic retries", async () => {
    publish.mockResolvedValue({ ok: false, error: "busy" });
    await saveDisplayName(fid, "Name");
    await retryPendingDisplayName(fid); // attempt 1 runs immediately
    publish.mockClear();
    await expect(retryPendingDisplayName(fid)).resolves.toBe(false); // too soon for attempt 2
    expect(publish).not.toHaveBeenCalled();
  });
});
