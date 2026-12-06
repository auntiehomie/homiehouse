import { COURSE_CAST_CALENDAR } from "@/content/course-cast-calendar";
import {
  courseCastLink,
  detroitClock,
  nextCourseCastStep,
  unknownCalendarCourses,
} from "@/lib/course-cast";

// Dec 7 2026, Detroit is UTC-5.
const at = (iso: string) => new Date(iso);

describe("course cast calendar", () => {
  it("only names real courses and one cast per day", () => {
    expect(unknownCalendarCourses()).toEqual([]);
    const dates = COURSE_CAST_CALENDAR.map((e) => e.date);
    expect(new Set(dates).size).toBe(dates.length);
  });

  it("keeps every cast inside a standard cast once the link is an embed", () => {
    for (const e of COURSE_CAST_CALENDAR) {
      expect(Buffer.byteLength(e.text, "utf8")).toBeLessThanOrEqual(320);
      expect(Buffer.byteLength(e.followUp, "utf8")).toBeLessThanOrEqual(320);
    }
  });

  it("tags links as the calendar campaign", () => {
    expect(courseCastLink("wallet-basics")).toBe(
      "https://homiehouse.lol/learn/library/wallet-basics?utm_source=farcaster&utm_medium=social&utm_campaign=content_calendar&utm_content=wallet-basics",
    );
  });
});

describe("nextCourseCastStep", () => {
  it("uses Detroit time for the date", () => {
    expect(detroitClock(at("2026-12-08T03:00:00Z"))).toEqual({
      date: "2026-12-07",
      hour: 22,
    });
  });

  it("waits for noon, then posts once", () => {
    expect(nextCourseCastStep(at("2026-12-07T16:10:00Z"), null, false)).toEqual(
      { action: "none", reason: "before-post-hour" },
    );
    expect(
      nextCourseCastStep(at("2026-12-07T17:10:00Z"), null, false),
    ).toMatchObject({ action: "post", entry: { course: "wallet-basics" } });
  });

  it("replies three hours after the main cast, then stops", () => {
    const posted = { castHash: "0xabc", createdAt: "2026-12-07T17:10:00Z" };
    expect(
      nextCourseCastStep(at("2026-12-07T19:10:00Z"), posted, false),
    ).toEqual({ action: "none", reason: "reply-not-due" });
    expect(
      nextCourseCastStep(at("2026-12-07T20:10:00Z"), posted, false),
    ).toMatchObject({ action: "reply", parentHash: "0xabc" });
    expect(
      nextCourseCastStep(at("2026-12-07T21:10:00Z"), posted, true),
    ).toEqual({ action: "none", reason: "done-today" });
  });

  it("never replies to a main cast whose publish was not confirmed", () => {
    expect(
      nextCourseCastStep(
        at("2026-12-07T22:10:00Z"),
        { castHash: null, createdAt: "2026-12-07T17:10:00Z" },
        false,
      ),
    ).toEqual({ action: "none", reason: "main-cast-unconfirmed" });
  });

  it("does nothing on days without a cast", () => {
    expect(nextCourseCastStep(at("2026-12-12T18:00:00Z"), null, false)).toEqual(
      { action: "none", reason: "no-cast-today" },
    );
  });
});
