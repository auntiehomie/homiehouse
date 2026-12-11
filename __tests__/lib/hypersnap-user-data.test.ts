import {
  fetchHypersnapUserData,
  parseUserDataResponse,
} from "@/lib/hypersnap-user-data";
import { resetNodeHealth } from "@/lib/hypersnap-nodes";

const fid = 4294967437;
const msg = (
  type: string | number,
  value: string,
  timestamp: number,
  f: number | string = fid,
) => ({
  data: {
    type: "MESSAGE_TYPE_USER_DATA_ADD",
    fid: f,
    timestamp,
    userDataBody: { type, value },
  },
});

describe("Hypersnap user data", () => {
  it("keeps the newest value for each field and ignores other FIDs", () => {
    const parsed = parseUserDataResponse(
      {
        messages: [
          msg("USER_DATA_TYPE_DISPLAY", "Old name", 10),
          msg("USER_DATA_TYPE_DISPLAY", "Aunthomiethe2nd", 20),
          msg("USER_DATA_TYPE_PFP", "https://cdn.example/p.jpg", 15),
          msg(3, "Little Bean", 5),
          msg("USER_DATA_TYPE_DISPLAY", "Someone else", 99, 1),
        ],
      },
      fid,
    );
    expect(parsed).toEqual({
      displayName: "Aunthomiethe2nd",
      pfpUrl: "https://cdn.example/p.jpg",
      bio: "Little Bean",
    });
  });

  it("accepts a single-message response and string FIDs", () => {
    expect(
      parseUserDataResponse(
        msg("USER_DATA_TYPE_PFP", "https://x/p.png", 1, String(fid)),
        fid,
      ),
    ).toEqual({ pfpUrl: "https://x/p.png" });
    expect(parseUserDataResponse({ messages: [] }, fid)).toEqual({});
    expect(parseUserDataResponse(null, fid)).toEqual({});
  });

  it("reads /v1/userDataByFid and returns nothing when nodes are down", async () => {
    resetNodeHealth();
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        messages: [msg("USER_DATA_TYPE_DISPLAY", "Name", 1)],
      }),
      clone: () => ({ text: async () => "" }),
    });
    await expect(fetchHypersnapUserData(fid)).resolves.toEqual({
      displayName: "Name",
    });
    expect(new URL((fetch as jest.Mock).mock.calls[0][0]).pathname).toBe(
      "/v1/userDataByFid",
    );

    global.fetch = jest.fn().mockRejectedValue(new Error("down"));
    await expect(fetchHypersnapUserData(fid)).resolves.toEqual({});
  });
});
