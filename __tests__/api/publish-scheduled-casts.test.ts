import { NextRequest } from "next/server";
import { GET } from "@/app/api/publish-scheduled-casts/route";
import { buildSignedMessage, CastType } from "@/lib/fc-message-builder";
import { sql } from "@/lib/db";
import { storedSignerStatus } from "@/lib/scheduled-cast-signer";
import { notifyScheduledCastProblem } from "@/lib/scheduled-cast-notify";

/** The SQL text and values of every update after the claim query. */
function updates() {
  return (sql as unknown as jest.Mock).mock.calls.slice(1).map(([strings, ...values]) => ({
    text: (strings as string[]).join("?"),
    values,
  }));
}

const okHub = () =>
  jest.fn(
    async () => new Response(JSON.stringify({ hash: "0x" + "cd".repeat(20) }), { status: 200 }),
  ) as any;

const series = (overrides: Record<string, unknown> = {}) => ({
  id: "s1",
  user_fid: 42,
  text: "gm homies",
  embeds: [],
  channel_id: null,
  signer_uuid: "enc:x",
  scheduled_time: new Date(Date.now() - 60_000).toISOString(),
  recurrence: { frequency: "daily", days: [0, 1, 2, 3, 4, 5, 6], time: "09:00", timeZone: "UTC" },
  occurrence_count: 0,
  failure_count: 0,
  ...overrides,
});

jest.mock("@noble/curves/ed25519", () => ({
  ed25519: {
    getPublicKey: jest.fn(() => new Uint8Array(32)),
    sign: jest.fn(() => new Uint8Array(64)),
  },
}));
jest.mock("@/lib/signer-crypto", () => ({
  decryptSignerKey: jest.fn(() => "11".repeat(32)),
}));
jest.mock("@/lib/hypersnap", () => ({ fetchChannelParentUrl: jest.fn() }));
jest.mock("@/lib/db", () => ({ sql: jest.fn() }));
jest.mock("@/lib/scheduled-casts-schema", () => ({
  ensureScheduledCastColumns: jest.fn(async () => {}),
}));
jest.mock("@/lib/scheduled-cast-signer", () => ({
  storedSignerStatus: jest.fn(async () => "unavailable"),
}));
jest.mock("@/lib/scheduled-cast-notify", () => ({
  notifyScheduledCastProblem: jest.fn(async () => {}),
}));
jest.mock("@/lib/fc-message-builder", () => {
  const actual = jest.requireActual("@/lib/fc-message-builder");
  return {
    ...actual,
    buildSignedMessage: jest.fn(async () => new Uint8Array([1, 2, 3])),
  };
});

const secret = "test-cron-secret".repeat(3);
const originalEnv = process.env;
const originalFetch = global.fetch;

function cronRequest() {
  return new NextRequest("https://homiehouse.lol/api/publish-scheduled-casts", {
    headers: { authorization: `Bearer ${secret}` },
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  process.env = { ...originalEnv, CRON_SECRET: secret };
});

afterEach(() => {
  process.env = originalEnv;
  global.fetch = originalFetch;
});

describe("publish-scheduled-casts cron", () => {
  it("marks casts over 320 bytes as LONG_CAST so the hub accepts them", async () => {
    const longText = `One thing I learned in “Blockchain Basics”: ${"x".repeat(300)} #HomieHouseLearning`;
    (sql as unknown as jest.Mock)
      .mockResolvedValueOnce([
        {
          id: "c1",
          user_fid: 42,
          text: longText,
          embeds: [],
          channel_id: null,
          signer_uuid: "enc:x",
        },
      ])
      .mockResolvedValue([]);
    global.fetch = jest.fn(
      async () =>
        new Response(JSON.stringify({ hash: "0x" + "ab".repeat(20) }), { status: 200 }),
    ) as any;

    const res = await GET(cronRequest());
    const body = await res.json();

    expect(body.results).toEqual([
      { id: "c1", success: true, cast_hash: "0x" + "ab".repeat(20) },
    ]);
    const input = (buildSignedMessage as jest.Mock).mock.calls[0][0];
    expect(input.body.castAddBody.type).toBe(CastType.LONG_CAST);
  });

  it("records the hub rejection detail when publishing fails", async () => {
    (sql as unknown as jest.Mock)
      .mockResolvedValueOnce([
        {
          id: "c2",
          user_fid: 42,
          text: "short",
          embeds: [],
          channel_id: null,
          signer_uuid: "enc:x",
        },
      ])
      .mockResolvedValue([]);
    global.fetch = jest.fn(
      async () =>
        new Response(
          JSON.stringify({
            errCode: "bad_request",
            message: "Failed to submit message",
            details: "invalid signer",
          }),
          { status: 400 },
        ),
    ) as any;

    const body = await (await GET(cronRequest())).json();

    expect(body.results).toEqual([
      { id: "c2", success: false, error: "invalid signer" },
    ]);
    expect(
      (buildSignedMessage as jest.Mock).mock.calls[0][0].body.castAddBody.type,
    ).toBe(CastType.CAST);
  });

  it("moves a repeating cast to its next time after posting", async () => {
    (sql as unknown as jest.Mock).mockResolvedValueOnce([series()]).mockResolvedValue([]);
    global.fetch = okHub();

    const body = await (await GET(cronRequest())).json();

    expect(body.results[0]).toMatchObject({ id: "s1", success: true });
    const [update] = updates();
    expect(update.text).toContain("status = 'pending'");
    const next = update.values.find(
      (v: unknown) => typeof v === "string" && /T09:00:00.000Z$/.test(v),
    ) as string;
    expect(new Date(next).getTime()).toBeGreaterThan(Date.now());
    expect(update.values).toContain(1); // occurrence_count
  });

  it("finishes a series once it reaches its number of posts", async () => {
    (sql as unknown as jest.Mock)
      .mockResolvedValueOnce([series({ occurrence_count: 2, recurrence_max_count: 3 })])
      .mockResolvedValue([]);
    global.fetch = okHub();

    await GET(cronRequest());

    const [update] = updates();
    expect(update.text).toContain("status = 'published'");
    expect(update.text).toContain("signer_uuid = 'cleared'");
  });

  it("pauses a series and tells the user when its posting key has expired", async () => {
    (sql as unknown as jest.Mock)
      .mockResolvedValueOnce([series({ signer_expires_at: new Date(Date.now() - 1000).toISOString() })])
      .mockResolvedValue([]);
    global.fetch = okHub();

    const body = await (await GET(cronRequest())).json();

    expect(buildSignedMessage).not.toHaveBeenCalled();
    expect(body.results[0]).toEqual({ id: "s1", success: false, error: "posting key expired" });
    const [update] = updates();
    expect(update.text).toContain("status = 'paused'");
    expect(update.text).toContain("pause_reason = 'key_expired'");
    expect(notifyScheduledCastProblem).toHaveBeenCalledWith(42, expect.stringContaining("posting key expired"));
  });

  it("marks a one-time cast failed with a renew message when the node rejects an expired key", async () => {
    (sql as unknown as jest.Mock)
      .mockResolvedValueOnce([
        { id: "c3", user_fid: 42, text: "later", embeds: [], channel_id: null, signer_uuid: "enc:x" },
      ])
      .mockResolvedValue([]);
    (storedSignerStatus as jest.Mock).mockResolvedValueOnce("inactive");
    global.fetch = jest.fn(
      async () => new Response(JSON.stringify({ details: "invalid signer" }), { status: 400 }),
    ) as any;

    await GET(cronRequest());

    const [update] = updates();
    expect(update.text).toContain("status = 'failed'");
    expect(update.values.join(" ")).toContain("Renew posting");
    expect(notifyScheduledCastProblem).toHaveBeenCalledWith(42, expect.stringContaining("didn't post"));
  });

  it("keeps a series going after one failed post and pauses it after three in a row", async () => {
    global.fetch = jest.fn(
      async () => new Response(JSON.stringify({ details: "node busy" }), { status: 503 }),
    ) as any;

    (sql as unknown as jest.Mock).mockResolvedValueOnce([series()]).mockResolvedValue([]);
    await GET(cronRequest());
    expect(updates()[0].text).toContain("status = 'pending'");
    expect(updates()[0].values).toContain("The last post didn't go out: node busy");

    (sql as unknown as jest.Mock).mockReset();
    (sql as unknown as jest.Mock).mockResolvedValueOnce([series({ failure_count: 2 })]).mockResolvedValue([]);
    await GET(cronRequest());
    expect(updates()[0].text).toContain("pause_reason = 'failures'");
    expect(notifyScheduledCastProblem).toHaveBeenCalled();
  });
});
