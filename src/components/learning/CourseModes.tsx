"use client";

import {
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import LessonCardDeck from "./LessonCardDeck";
import { trackEvent } from "@/lib/analytics-events";

type DeckProps = ComponentProps<typeof LessonCardDeck>;

/**
 * A course opens as its 60-second version; the full course is one tap away.
 * Someone already partway through the full course goes straight back to it.
 */
export default function CourseModes({
  courseId,
  title,
  minutes,
  fullLesson,
  quickLesson,
  options,
  quickOptions,
  summaryDisclaimer,
  fullFinish,
  quickExtra,
}: {
  courseId: string;
  title: string;
  minutes: number;
  fullLesson: DeckProps["lesson"];
  quickLesson: DeckProps["lesson"];
  options: DeckProps["options"];
  quickOptions: DeckProps["options"];
  summaryDisclaimer?: string;
  fullFinish: ReactNode;
  /** Shown on the quick version's last card, under "Keep going". */
  quickExtra?: ReactNode;
}) {
  const modeKey = `hh_course_mode:${courseId}`;
  const [mode, setMode] = useState<"quick" | "full">("quick");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(modeKey);
      const inProgress =
        Number(localStorage.getItem(`hh_course_position:${courseId}`)) > 0;
      if (saved === "full" || (saved !== "quick" && inProgress))
        setMode("full");
    } catch {
      /* private mode */
    }
  }, [modeKey, courseId]);

  const choose = (next: "quick" | "full") => {
    setMode(next);
    try {
      localStorage.setItem(modeKey, next);
    } catch {
      /* private mode */
    }
    if (next === "full")
      trackEvent("join_cta_clicked", {
        action: "full_course",
        surface: "course",
        course: courseId,
      });
  };

  const tab = (value: "quick" | "full", label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === value}
      onClick={() => choose(value)}
      className={`min-h-[40px] flex-1 rounded-lg px-3 text-sm font-semibold ${mode === value ? "bg-[var(--accent)] text-white" : "text-[var(--muted-on-dark)]"}`}
    >
      {label}
    </button>
  );

  return (
    <>
      <div
        role="tablist"
        aria-label="Course length"
        className="mt-8 flex gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1"
      >
        {tab("quick", "60-second version")}
        {tab("full", `Full course · ${minutes} min`)}
      </div>
      <div className="[&>section]:!mt-3">
        {mode === "quick" ? (
          <LessonCardDeck
            key="quick"
            deckId={`${courseId}:quick`}
            title={title}
            lesson={quickLesson}
            options={quickOptions}
            summaryDisclaimer={summaryDisclaimer}
            finish={
              <div className="flex flex-col gap-3">
                <p className="m-0 leading-7 text-[var(--muted-on-dark)]">
                  That’s the core idea. The full course covers the rest, with
                  examples and a short quiz.
                </p>
                <button
                  type="button"
                  onClick={() => choose("full")}
                  className="min-h-[48px] rounded-xl bg-[var(--accent)] px-5 font-semibold text-white"
                >
                  Keep going: full course · {minutes} min →
                </button>
                {quickExtra}
              </div>
            }
          />
        ) : (
          <LessonCardDeck
            key="full"
            deckId={courseId}
            title={title}
            lesson={fullLesson}
            options={options}
            summaryDisclaimer={summaryDisclaimer}
            finish={fullFinish}
          />
        )}
      </div>
    </>
  );
}
