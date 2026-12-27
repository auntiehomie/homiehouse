import {
  COURSE_CAST_CALENDAR,
  type CourseCast,
} from "@/content/course-cast-calendar";
import { CURATED_CURRICULUM } from "./curated-curriculum";

export const COURSE_CAST_SOURCE = "course-cast";
export const COURSE_CAST_REPLY_SOURCE = "course-cast-reply";
export const COURSE_CAST_SOURCES = [
  COURSE_CAST_SOURCE,
  COURSE_CAST_REPLY_SOURCE,
];

const ZONE = "America/Detroit";
/** Local hour the main cast goes out, and how long until the answer reply. */
export const POST_HOUR = 12;
export const REPLY_AFTER_MS = 3 * 60 * 60 * 1000;

/** Date and hour in Detroit for a moment. */
export function detroitClock(now: Date): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")),
  };
}

export function courseCastFor(date: string): CourseCast | undefined {
  return COURSE_CAST_CALENDAR.find((entry) => entry.date === date);
}

/** The course page a cast embeds, tagged so its traffic shows as the calendar campaign. */
export function courseCastLink(
  course: string,
  origin = process.env.NEXT_PUBLIC_BASE_URL || "https://homiehouse.app",
): string {
  const url = new URL(`/learn/library/${course}`, origin);
  url.searchParams.set("utm_source", "farcaster");
  url.searchParams.set("utm_medium", "social");
  url.searchParams.set("utm_campaign", "content_calendar");
  url.searchParams.set("utm_content", course);
  return url.toString();
}

export type CourseCastStep =
  | { action: "none"; reason: string }
  | { action: "post"; entry: CourseCast }
  | { action: "reply"; entry: CourseCast; parentHash: string };

/**
 * What the hourly run should do. `posted` and `replied` are what agent_posts
 * already holds for today's date; posting waits for POST_HOUR and the reply
 * waits REPLY_AFTER_MS after the main cast.
 */
export function nextCourseCastStep(
  now: Date,
  posted: { castHash: string | null; createdAt: string } | null,
  replied: boolean,
): CourseCastStep {
  const { date, hour } = detroitClock(now);
  const entry = courseCastFor(date);
  if (!entry) return { action: "none", reason: "no-cast-today" };
  if (!posted)
    return hour >= POST_HOUR
      ? { action: "post", entry }
      : { action: "none", reason: "before-post-hour" };
  if (replied) return { action: "none", reason: "done-today" };
  if (!posted.castHash)
    return { action: "none", reason: "main-cast-unconfirmed" };
  if (now.getTime() - Date.parse(posted.createdAt) < REPLY_AFTER_MS)
    return { action: "none", reason: "reply-not-due" };
  return { action: "reply", entry, parentHash: posted.castHash };
}

/** Course ids in the calendar that are not curated courses (would embed a 404). */
export function unknownCalendarCourses(): string[] {
  const ids = new Set(CURATED_CURRICULUM.map((c) => c.module.id));
  return COURSE_CAST_CALENDAR.filter((e) => !ids.has(e.course)).map(
    (e) => `${e.date}:${e.course}`,
  );
}
