import { NextRequest } from "next/server";
import { PATCH, POST } from "@/app/api/schedule-cast/route";
import { sql } from "@/lib/db";
import { signerKeyExpiry } from "@/lib/scheduled-cast-signer";

jest.mock("@/lib/db", () => ({ sql: jest.fn() }));
jest.mock("@/lib/ratelimit", () => ({ rateLimit: jest.fn(async () => ({ success: true })) }));
jest.mock("@/lib/auth", () => ({
  verifyFarcasterSignerAuth: jest.fn(async () => 42),
  verifyFarcasterSignerKey: jest.fn(async () => 42),
}));
jest.mock("@/lib/signer-crypto", () => ({ encryptSignerKey: jest.fn(() => "enc:stored") }));
jest.mock("@/lib/scheduled-casts-schema", () => ({
  ensureScheduledCastColumns: jest.fn(async () => {}),
}));
jest.mock("@/lib/scheduled-cast-signer", () => ({ signerKeyExpiry: jest.fn(async () => null) }));

const key = "11".repeat(32);
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);

function request(method: string, body: unknown, withKey = true) {
  return new NextRequest("https://homiehouse.app/api/schedule-cast", {
    method,
    headers: { "content-type": "application/json", ...(withKey ? { "x-signer-key": key } : {}) },
    body: JSON.stringify(body),
  });
}

function insertValues() {
  const call = (sql as unknown as jest.Mock).mock.calls.find(([strings]) =>
    (strings as string[]).join("").includes("INSERT INTO scheduled_casts"),
  );
  return call ? call.slice(1) : null;
}

beforeEach(() => {
  jest.clearAllMocks();
  (sql as unknown as jest.Mock).mockImplementation(async (strings: string[]) =>
    strings.join("").includes("INSERT") ? [{ id: "new", signer_uuid: "enc:stored", text: "gm" }] : [],
  );
});

describe("POST /api/schedule-cast", () => {
  it("stores a weekly repeat at the first matching time and never returns the stored key", async () => {
    const start = new Date("2030-01-07T14:00:00Z"); // Monday 9:00 in Detroit
    const res = await POST(
      request("POST", {
        text: "gm",
        fid: 42,
        scheduled_time: start.toISOString(),
        recurrence: {
          frequency: "weekly",
          days: [1, 3],
          time: "09:00",
          timeZone: "America/Detroit",
          ends: { type: "after", count: 5 },
        },
      }),
    );
    const body = await res.json();

    expect(body.ok).toBe(true);
    expect(body.scheduled_cast.signer_uuid).toBeUndefined();
    const values = insertValues()!;
    expect(values).toContain("2030-01-07T14:00:00.000Z");
    expect(JSON.parse(values.find((v: unknown) => typeof v === "string" && v.includes("frequency")))).toEqual({
      frequency: "weekly",
      days: [1, 3],
      time: "09:00",
      timeZone: "America/Detroit",
    });
    expect(values).toContain(5);
  });

  it("refuses a one-time cast set after the posting key expires", async () => {
    jest.mocked(signerKeyExpiry).mockResolvedValueOnce(inDays(3));
    const res = await POST(request("POST", { text: "later", fid: 42, scheduled_time: inDays(10).toISOString() }));
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toContain("posting key expires");
    expect(insertValues()).toBeNull();
  });

  it("accepts a repeat past the key expiry and says it will pause then", async () => {
    jest.mocked(signerKeyExpiry).mockResolvedValueOnce(inDays(3));
    const res = await POST(
      request("POST", {
        text: "gm",
        fid: 42,
        scheduled_time: inDays(1).toISOString(),
        recurrence: { frequency: "daily", time: "09:00", timeZone: "UTC" },
      }),
    );
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.message).toContain("pause when your posting key expires");
  });

  it("explains a bad repeat setting", async () => {
    const res = await POST(
      request("POST", {
        text: "gm",
        fid: 42,
        scheduled_time: inDays(1).toISOString(),
        recurrence: { frequency: "weekly", days: [], time: "09:00", timeZone: "UTC" },
      }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Pick at least one day to repeat on.");
  });
});

describe("PATCH /api/schedule-cast", () => {
  const paused = {
    id: "00000000-0000-4000-8000-000000000001",
    user_fid: 42,
    status: "paused",
    text: "gm",
    scheduled_time: new Date(Date.now() - 86_400_000).toISOString(),
    recurrence: { frequency: "daily", days: [0, 1, 2, 3, 4, 5, 6], time: "09:00", timeZone: "UTC" },
    occurrence_count: 4,
  };

  it("needs the current posting key to resume a paused series", async () => {
    (sql as unknown as jest.Mock).mockResolvedValueOnce([paused]);
    const res = await PATCH(request("PATCH", { id: paused.id, fid: 42, action: "resume" }, false));
    expect(res.status).toBe(401);
  });

  it("resumes at the next time from now with the new key", async () => {
    (sql as unknown as jest.Mock)
      .mockResolvedValueOnce([paused])
      .mockResolvedValueOnce([{ ...paused, status: "pending", signer_uuid: "enc:stored" }]);
    const res = await PATCH(request("PATCH", { id: paused.id, fid: 42, action: "resume" }));
    const body = await res.json();

    expect(body.ok).toBe(true);
    expect(body.scheduled_cast.signer_uuid).toBeUndefined();
    const [strings, ...values] = (sql as unknown as jest.Mock).mock.calls[1];
    expect((strings as string[]).join("")).toContain("status = 'pending'");
    expect(values).toContain("enc:stored");
    const next = values.find((v: unknown) => typeof v === "string" && /T09:00:00.000Z$/.test(v)) as string;
    expect(new Date(next).getTime()).toBeGreaterThan(Date.now());
  });

  it("only pauses an active repeating cast", async () => {
    (sql as unknown as jest.Mock).mockResolvedValueOnce([{ ...paused, recurrence: null, status: "pending" }]);
    const res = await PATCH(request("PATCH", { id: paused.id, fid: 42, action: "pause" }));
    expect(res.status).toBe(400);
  });
});
