/**
 * Recurring cast schedules.
 *
 * A recurring scheduled cast is one `scheduled_casts` row that moves its own
 * `scheduled_time` forward after each post. The rule is stored as wall-clock
 * time in the author's IANA time zone ("9:00 on Mon/Wed/Fri in
 * America/Detroit"), so a 9 AM cast stays at 9 AM across daylight saving
 * changes instead of drifting by an hour.
 *
 * Pure and dependency-free: it is shared by the API routes, the cron publisher
 * and the composer UI.
 */

export type RecurrenceFrequency = "daily" | "weekly";

export interface CastRecurrence {
  frequency: RecurrenceFrequency;
  /** Weekdays to post on, 0 = Sunday … 6 = Saturday, in `timeZone`. */
  days: number[];
  /** Local posting time, "HH:MM" (24-hour). */
  time: string;
  /** IANA time zone the days and time are read in. */
  timeZone: string;
}

export type RecurrenceEnds =
  | { type: "never" }
  | { type: "on"; date: string } // YYYY-MM-DD, inclusive, in the rule's time zone
  | { type: "after"; count: number };

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const WEEKDAYS = [1, 2, 3, 4, 5];
export const MAX_OCCURRENCES = 1000;
const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/** A rule the user sent that cannot be scheduled. The message is user-facing. */
export class RecurrenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RecurrenceError";
  }
}

export function isValidTimeZone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== "string" || !timeZone || timeZone.length > 64)
    return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

function parseTime(time: unknown): { hour: number; minute: number } | null {
  if (typeof time !== "string") return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null;
}

/** Validate and normalise a recurrence rule from a request body. */
export function parseRecurrence(input: unknown): CastRecurrence {
  if (!input || typeof input !== "object")
    throw new RecurrenceError("Repeat settings are missing.");
  const raw = input as Record<string, unknown>;
  const frequency = raw.frequency;
  if (frequency !== "daily" && frequency !== "weekly")
    throw new RecurrenceError("Repeat must be daily or weekly.");
  if (!parseTime(raw.time))
    throw new RecurrenceError("Repeat time must look like 09:30.");
  if (!isValidTimeZone(raw.timeZone))
    throw new RecurrenceError("Your time zone could not be read.");

  let days: number[];
  if (frequency === "daily") {
    days = [...ALL_DAYS];
  } else {
    if (!Array.isArray(raw.days) || raw.days.length === 0)
      throw new RecurrenceError("Pick at least one day to repeat on.");
    if (!raw.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6))
      throw new RecurrenceError("Repeat days are not valid.");
    days = [...new Set(raw.days as number[])].sort((a, b) => a - b);
  }
  return {
    frequency,
    days,
    time: raw.time as string,
    timeZone: raw.timeZone as string,
  };
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** Wall-clock parts of an instant in a time zone. */
export function zonedParts(instant: Date, timeZone: string): ZonedParts {
  const parts: Record<string, number> = {};
  for (const part of formatterFor(timeZone).formatToParts(instant)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour === 24 ? 0 : parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
}

function offsetMs(instantMs: number, timeZone: string): number {
  const p = zonedParts(new Date(instantMs), timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(instantMs / 1000) * 1000;
}

/**
 * The instant at which a wall-clock time happens in a time zone. A time that
 * does not exist (skipped by a spring-forward change) shifts by that hour; an
 * ambiguous one (repeated in the fall) resolves to one of its two instants.
 */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const local = Date.UTC(year, month - 1, day, hour, minute);
  const first = local - offsetMs(local, timeZone);
  const second = local - offsetMs(first, timeZone);
  return new Date(second);
}

/** The first posting time strictly after `after`. */
export function nextOccurrence(rule: CastRecurrence, after: Date): Date {
  const time = parseTime(rule.time);
  if (!time) throw new RecurrenceError("Repeat time must look like 09:30.");
  const days = rule.frequency === "daily" ? ALL_DAYS : rule.days;
  const start = zonedParts(after, rule.timeZone);
  // 8 days always covers a full week; a few more allow for DST edge cases.
  for (let i = 0; i < 10; i++) {
    const date = new Date(Date.UTC(start.year, start.month - 1, start.day + i));
    if (!days.includes(date.getUTCDay())) continue;
    const candidate = zonedTimeToUtc(
      date.getUTCFullYear(),
      date.getUTCMonth() + 1,
      date.getUTCDate(),
      time.hour,
      time.minute,
      rule.timeZone,
    );
    if (candidate.getTime() > after.getTime()) return candidate;
  }
  throw new RecurrenceError("No upcoming day matches these repeat settings.");
}

/** The first posting time at or after `start` (the time the user picked). */
export function firstOccurrence(rule: CastRecurrence, start: Date): Date {
  return nextOccurrence(rule, new Date(start.getTime() - 1));
}

/** Local "HH:MM" of an instant in a time zone. */
export function localTimeOf(instant: Date, timeZone: string): string {
  const p = zonedParts(instant, timeZone);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

/** Local weekday (0 = Sunday) of an instant in a time zone. */
export function localWeekdayOf(instant: Date, timeZone: string): number {
  const p = zonedParts(instant, timeZone);
  return new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
}

/**
 * Turn the "ends" choice into stored limits. An end date covers that whole
 * local day.
 */
export function parseEnds(
  input: unknown,
  timeZone: string,
): { endAt: Date | null; maxCount: number | null } {
  if (!input || typeof input !== "object") return { endAt: null, maxCount: null };
  const raw = input as Record<string, unknown>;
  if (raw.type === "never" || raw.type === undefined)
    return { endAt: null, maxCount: null };
  if (raw.type === "after") {
    const count = Number(raw.count);
    if (!Number.isInteger(count) || count < 1 || count > MAX_OCCURRENCES)
      throw new RecurrenceError(
        `Number of posts must be between 1 and ${MAX_OCCURRENCES}.`,
      );
    return { endAt: null, maxCount: count };
  }
  if (raw.type === "on") {
    const match =
      typeof raw.date === "string" &&
      /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.date);
    if (!match) throw new RecurrenceError("End date must be a valid date.");
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const check = new Date(Date.UTC(year, month - 1, day));
    if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day)
      throw new RecurrenceError("End date must be a valid date.");
    const endAt = new Date(
      zonedTimeToUtc(year, month, day, 23, 59, timeZone).getTime() + 59_999,
    );
    return { endAt, maxCount: null };
  }
  throw new RecurrenceError("Repeat end setting is not valid.");
}

/** Whether a series should stop instead of posting at `nextTime`. */
export function seriesHasEnded(
  nextTime: Date,
  postedCount: number,
  endAt: Date | string | null | undefined,
  maxCount: number | null | undefined,
): boolean {
  if (maxCount != null && postedCount >= maxCount) return true;
  if (endAt != null && nextTime.getTime() > new Date(endAt).getTime()) return true;
  return false;
}

function formatClock(time: string): string {
  const parsed = parseTime(time);
  if (!parsed) return time;
  const hour12 = parsed.hour % 12 === 0 ? 12 : parsed.hour % 12;
  const suffix = parsed.hour < 12 ? "AM" : "PM";
  return `${hour12}:${String(parsed.minute).padStart(2, "0")} ${suffix}`;
}

/** "Every day at 9:00 AM", "Weekdays at 9:00 AM", "Mon, Wed at 9:00 AM". */
export function describeRecurrence(rule: CastRecurrence): string {
  const at = `at ${formatClock(rule.time)}`;
  const days = rule.frequency === "daily" ? ALL_DAYS : rule.days;
  const key = days.join(",");
  if (key === ALL_DAYS.join(",")) return `Every day ${at}`;
  if (key === WEEKDAYS.join(",")) return `Weekdays ${at}`;
  if (key === "0,6") return `Weekends ${at}`;
  if (days.length === 1) return `Every ${DAY_LONG[days[0]]} ${at}`;
  return `${days.map((d) => DAY_SHORT[d]).join(", ")} ${at}`;
}

export const DAY_LABELS = DAY_SHORT;
