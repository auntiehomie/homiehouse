"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import {
  ALL_DAYS,
  DAY_LABELS,
  WEEKDAYS,
  describeRecurrence,
  type CastRecurrence,
} from "@/lib/cast-recurrence";

export type RepeatChoice = "none" | "daily" | "weekdays" | "weekly" | "custom";
export type EndsChoice = "never" | "on" | "after";

export interface ScheduleDraft {
  /** datetime-local value, in the device's time zone. */
  when: string;
  repeat: RepeatChoice;
  /** Custom days, 0 = Sunday. */
  days: number[];
  ends: EndsChoice;
  /** YYYY-MM-DD */
  endDate: string;
  endCount: number;
}

export function emptySchedule(): ScheduleDraft {
  return { when: "", repeat: "none", days: [], ends: "never", endDate: "", endCount: 10 };
}

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** A Date as a datetime-local value in the device's time zone. */
export function localInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function sameDays(a: number[], b: number[]) {
  return a.length === b.length && a.every((d, i) => d === b[i]);
}

function daysFor(draft: ScheduleDraft, startWeekday: number): number[] {
  switch (draft.repeat) {
    case "daily":
      return [...ALL_DAYS];
    case "weekdays":
      return [...WEEKDAYS];
    case "weekly":
      return [startWeekday];
    case "custom":
      return [...draft.days].sort((a, b) => a - b);
    default:
      return [];
  }
}

export interface SchedulePayload {
  scheduled_time: string;
  timeZone: string;
  recurrence?: {
    frequency: "daily" | "weekly";
    days?: number[];
    time: string;
    timeZone: string;
    ends:
      | { type: "never" }
      | { type: "on"; date: string }
      | { type: "after"; count: number };
  };
}

/** The request fields for a schedule, or a message saying what to fix. */
export function buildSchedulePayload(
  draft: ScheduleDraft,
  now = new Date(),
  options: { allowPastStartForRepeats?: boolean } = {},
): SchedulePayload | { error: string } {
  if (!draft.when) return { error: "Pick a date and time." };
  const start = new Date(draft.when);
  if (!Number.isFinite(start.getTime())) return { error: "Pick a date and time." };
  // When editing a repeating cast the first post may already be behind it;
  // the server then moves to the next matching time.
  const pastAllowed = options.allowPastStartForRepeats && draft.repeat !== "none";
  if (start <= now && !pastAllowed) return { error: "Scheduled time must be in the future." };
  const timeZone = deviceTimeZone();
  const payload: SchedulePayload = { scheduled_time: start.toISOString(), timeZone };
  if (draft.repeat === "none") return payload;

  const days = daysFor(draft, start.getDay());
  if (!days.length) return { error: "Pick at least one day to repeat on." };

  let ends: NonNullable<SchedulePayload["recurrence"]>["ends"] = { type: "never" };
  if (draft.ends === "on") {
    if (!draft.endDate) return { error: "Pick the date the repeats end." };
    if (draft.endDate < draft.when.slice(0, 10))
      return { error: "The end date is before the first post." };
    ends = { type: "on", date: draft.endDate };
  } else if (draft.ends === "after") {
    const count = Math.floor(Number(draft.endCount));
    if (!Number.isFinite(count) || count < 1 || count > 1000)
      return { error: "Number of posts must be between 1 and 1000." };
    ends = { type: "after", count };
  }

  payload.recurrence = {
    frequency: draft.repeat === "daily" ? "daily" : "weekly",
    ...(draft.repeat === "daily" ? {} : { days }),
    time: draft.when.slice(11, 16),
    timeZone,
    ends,
  };
  return payload;
}

/** Fill the picker from a saved scheduled cast, for editing. */
export function scheduleDraftFromCast(cast: {
  scheduled_time: string;
  recurrence?: CastRecurrence | null;
  recurrence_end_at?: string | null;
  recurrence_max_count?: number | null;
}): ScheduleDraft {
  const start = new Date(cast.scheduled_time);
  const when = localInputValue(start);
  const draft: ScheduleDraft = { ...emptySchedule(), when };
  const rule = cast.recurrence;
  if (!rule) return draft;
  const days = rule.frequency === "daily" ? ALL_DAYS : [...rule.days].sort((a, b) => a - b);
  if (sameDays(days, ALL_DAYS)) draft.repeat = "daily";
  else if (sameDays(days, WEEKDAYS)) draft.repeat = "weekdays";
  else if (days.length === 1 && days[0] === start.getDay()) draft.repeat = "weekly";
  else {
    draft.repeat = "custom";
    draft.days = days;
  }
  if (cast.recurrence_max_count) {
    draft.ends = "after";
    draft.endCount = cast.recurrence_max_count;
  } else if (cast.recurrence_end_at) {
    draft.ends = "on";
    draft.endDate = localInputValue(new Date(new Date(cast.recurrence_end_at).getTime() - 60_000)).slice(0, 10);
  }
  return draft;
}

/** Plain-language summary of what the picker will do. */
export function describeDraft(draft: ScheduleDraft): string | null {
  if (!draft.when || draft.repeat === "none") return null;
  const start = new Date(draft.when);
  if (!Number.isFinite(start.getTime())) return null;
  const days = daysFor(draft, start.getDay());
  if (!days.length) return null;
  const rule: CastRecurrence = {
    frequency: draft.repeat === "daily" ? "daily" : "weekly",
    days,
    time: draft.when.slice(11, 16),
    timeZone: deviceTimeZone(),
  };
  let text = `Posts ${describeRecurrence(rule).replace(/^Every/, "every").replace(/^Weekdays/, "on weekdays").replace(/^Weekends/, "on weekends")}`;
  if (draft.ends === "on" && draft.endDate) text += ` until ${new Date(`${draft.endDate}T12:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
  if (draft.ends === "after" && draft.endCount > 0) text += `, ${draft.endCount} time${draft.endCount === 1 ? "" : "s"}`;
  return `${text}.`;
}

const fieldStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "10px 14px",
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  color: "var(--text-on-dark)",
  fontSize: 14,
  outline: "none",
  fontFamily: "inherit",
};

const labelStyle: CSSProperties = {
  fontSize: 12,
  color: "var(--muted-on-dark)",
  marginBottom: 4,
  display: "block",
};

export default function SchedulePicker({
  value,
  onChange,
  showListLink = true,
}: {
  value: ScheduleDraft;
  onChange: (next: ScheduleDraft) => void;
  showListLink?: boolean;
}) {
  const set = (patch: Partial<ScheduleDraft>) => onChange({ ...value, ...patch });
  const startWeekday = value.when ? new Date(value.when).getDay() : new Date().getDay();
  const summary = describeDraft(value);

  return (
    <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 10 }}>
      <div>
        <label style={labelStyle} htmlFor="schedule-when">
          {value.repeat === "none" ? "Post at" : "First post"}
        </label>
        <input
          id="schedule-when"
          type="datetime-local"
          value={value.when}
          onChange={(e) => set({ when: e.target.value })}
          min={localInputValue(new Date())}
          style={fieldStyle}
        />
      </div>

      <div>
        <label style={labelStyle} htmlFor="schedule-repeat">Repeat</label>
        <select
          id="schedule-repeat"
          value={value.repeat}
          onChange={(e) => {
            const repeat = e.target.value as RepeatChoice;
            set({
              repeat,
              days: repeat === "custom" && value.days.length === 0 ? [startWeekday] : value.days,
            });
          }}
          style={fieldStyle}
        >
          <option value="none">Does not repeat</option>
          <option value="daily">Every day</option>
          <option value="weekdays">Weekdays (Mon to Fri)</option>
          <option value="weekly">Every week on {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][startWeekday]}</option>
          <option value="custom">Custom days</option>
        </select>
      </div>

      {value.repeat === "custom" && (
        <div role="group" aria-label="Repeat on" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {DAY_LABELS.map((label, day) => {
            const on = value.days.includes(day);
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  set({ days: on ? value.days.filter((d) => d !== day) : [...value.days, day] })
                }
                style={{
                  padding: "6px 10px",
                  borderRadius: 16,
                  border: "1px solid var(--border)",
                  background: on ? "var(--btn-primary-bg, #fff)" : "var(--surface)",
                  color: on ? "var(--btn-primary-color, #000)" : "var(--text-on-dark)",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {value.repeat !== "none" && (
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <div style={{ flex: 1 }}>
            <label style={labelStyle} htmlFor="schedule-ends">Ends</label>
            <select
              id="schedule-ends"
              value={value.ends}
              onChange={(e) => set({ ends: e.target.value as EndsChoice })}
              style={fieldStyle}
            >
              <option value="never">Never (pause or cancel any time)</option>
              <option value="on">On a date</option>
              <option value="after">After a number of posts</option>
            </select>
          </div>
          {value.ends === "on" && (
            <input
              type="date"
              aria-label="End date"
              value={value.endDate}
              min={value.when ? value.when.slice(0, 10) : undefined}
              onChange={(e) => set({ endDate: e.target.value })}
              style={{ ...fieldStyle, flex: 1 }}
            />
          )}
          {value.ends === "after" && (
            <input
              type="number"
              aria-label="Number of posts"
              min={1}
              max={1000}
              value={value.endCount}
              onChange={(e) => set({ endCount: Number(e.target.value) })}
              style={{ ...fieldStyle, width: 100, flex: "none" }}
            />
          )}
        </div>
      )}

      {(summary || showListLink) && (
        <div style={{ fontSize: 12, color: "var(--muted-on-dark)", display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <span>{summary}</span>
          {showListLink && (
            <Link href="/scheduled" style={{ color: "var(--muted-on-dark)", textDecoration: "underline" }}>
              See scheduled casts
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
