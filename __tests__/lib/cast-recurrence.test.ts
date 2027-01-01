import {
  describeRecurrence,
  firstOccurrence,
  nextOccurrence,
  parseEnds,
  parseRecurrence,
  RecurrenceError,
  seriesHasEnded,
} from "@/lib/cast-recurrence";

const detroit = (days: number[], time = "09:00") =>
  parseRecurrence({ frequency: "weekly", days, time, timeZone: "America/Detroit" });

describe("parseRecurrence", () => {
  it("fills every day for a daily rule and sorts weekly days", () => {
    expect(
      parseRecurrence({ frequency: "daily", time: "07:15", timeZone: "UTC" }).days,
    ).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(detroit([5, 1, 3, 1]).days).toEqual([1, 3, 5]);
  });

  it.each([
    [{ frequency: "hourly", time: "09:00", timeZone: "UTC" }],
    [{ frequency: "weekly", days: [], time: "09:00", timeZone: "UTC" }],
    [{ frequency: "weekly", days: [7], time: "09:00", timeZone: "UTC" }],
    [{ frequency: "daily", time: "9am", timeZone: "UTC" }],
    [{ frequency: "daily", time: "09:00", timeZone: "Mars/Olympus" }],
  ])("rejects %j with a readable message", (input) => {
    expect(() => parseRecurrence(input)).toThrow(RecurrenceError);
  });
});

describe("nextOccurrence", () => {
  it("walks Mon/Wed/Fri at 9 AM local time", () => {
    const rule = detroit([1, 3, 5]);
    let t = new Date("2027-01-06T15:00:00Z"); // Wed 10:00 EST, after today's post
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      t = nextOccurrence(rule, t);
      seen.push(t.toISOString());
    }
    expect(seen).toEqual([
      "2027-01-08T14:00:00.000Z", // Fri
      "2027-01-11T14:00:00.000Z", // Mon
      "2027-01-13T14:00:00.000Z", // Wed
    ]);
  });

  it("keeps the same wall-clock time across a daylight saving change", () => {
    const rule = parseRecurrence({ frequency: "daily", time: "09:00", timeZone: "America/Detroit" });
    const before = nextOccurrence(rule, new Date("2027-03-13T00:00:00Z"));
    const after = nextOccurrence(rule, before);
    expect(before.toISOString()).toBe("2027-03-13T14:00:00.000Z"); // EST
    expect(after.toISOString()).toBe("2027-03-14T13:00:00.000Z"); // EDT
  });

  it("uses the date in the rule's time zone, not UTC", () => {
    const rule = parseRecurrence({ frequency: "weekly", days: [6], time: "00:30", timeZone: "Asia/Kolkata" });
    // Fri 18:00 UTC is Fri 23:30 in India, so Saturday 00:30 there is one hour later.
    expect(nextOccurrence(rule, new Date("2027-01-01T18:00:00Z")).toISOString()).toBe(
      "2027-01-01T19:00:00.000Z",
    );
  });

  it("starts a series on the picked time when it matches", () => {
    const rule = detroit([1]);
    expect(firstOccurrence(rule, new Date("2027-01-04T14:00:00Z")).toISOString()).toBe(
      "2027-01-04T14:00:00.000Z",
    );
  });
});

describe("ends", () => {
  it("covers the whole local end day", () => {
    const { endAt } = parseEnds({ type: "on", date: "2027-02-01" }, "America/Detroit");
    expect(endAt?.toISOString()).toBe("2027-02-02T04:59:59.999Z");
    expect(seriesHasEnded(new Date("2027-02-01T14:00:00Z"), 0, endAt, null)).toBe(false);
    expect(seriesHasEnded(new Date("2027-02-02T14:00:00Z"), 0, endAt, null)).toBe(true);
  });

  it("stops after the set number of posts", () => {
    const { maxCount } = parseEnds({ type: "after", count: 3 }, "UTC");
    expect(seriesHasEnded(new Date(), 2, null, maxCount)).toBe(false);
    expect(seriesHasEnded(new Date(), 3, null, maxCount)).toBe(true);
  });

  it("rejects an impossible date", () => {
    expect(() => parseEnds({ type: "on", date: "2027-02-30" }, "UTC")).toThrow(RecurrenceError);
  });
});

it("describes rules in plain words", () => {
  expect(describeRecurrence(parseRecurrence({ frequency: "daily", time: "09:00", timeZone: "UTC" }))).toBe(
    "Every day at 9:00 AM",
  );
  expect(describeRecurrence(detroit([1, 2, 3, 4, 5], "17:30"))).toBe("Weekdays at 5:30 PM");
  expect(describeRecurrence(detroit([2], "12:05"))).toBe("Every Tuesday at 12:05 PM");
  expect(describeRecurrence(detroit([1, 3, 5]))).toBe("Mon, Wed, Fri at 9:00 AM");
});
