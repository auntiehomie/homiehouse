"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { trackEvent } from "@/lib/analytics-events";
import type { DailyHook } from "@/lib/quick-lesson";

const DISMISS_KEY = "hh_feed_lesson_dismissed";
const today = () => Math.floor(Date.now() / 86_400_000);

/**
 * Today's one-question lesson, shown in the feed between casts. Answering
 * reveals why, then offers the 60-second course. Dismissed for the day on "Not now".
 */
export default function FeedLessonCard() {
  const [hook, setHook] = useState<DailyHook | null>(null);
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    const day = today();
    try {
      if (localStorage.getItem(DISMISS_KEY) === String(day)) return;
    } catch {
      /* private mode */
    }
    let cancelled = false;
    fetch(`/api/learn/daily-hook?day=${day}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.hook) setHook(data.hook);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!hook) return null;
  const { question } = hook;
  const answered = picked !== null;
  const right = picked === question.correctIndex;

  const pick = (i: number) => {
    if (answered) return;
    setPicked(i);
    trackEvent("hook_answered", {
      surface: "feed",
      course: hook.slug,
      correct: i === question.correctIndex,
    });
  };
  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(today()));
    } catch {
      /* private mode */
    }
    setHook(null);
  };

  return (
    <aside
      className="surface"
      aria-label="Today’s 60-second lesson"
      style={{
        padding: 16,
        borderColor: "color-mix(in srgb, var(--accent) 45%, var(--border))",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span
          style={{
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: ".08em",
            textTransform: "uppercase",
            color: "var(--accent)",
          }}
        >
          🎓 60-second lesson
        </span>
        <button
          type="button"
          onClick={dismiss}
          style={{
            minHeight: 32,
            padding: "0 10px",
            border: 0,
            background: "transparent",
            color: "var(--muted-on-dark)",
            fontSize: 13,
            cursor: "pointer",
          }}
        >
          Not now
        </button>
      </div>
      <p
        style={{
          margin: "8px 0 12px",
          fontSize: 17,
          fontWeight: 700,
          lineHeight: 1.4,
          color: "var(--text-on-dark)",
        }}
      >
        {question.question}
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {question.options.map((option, i) => {
          const isRight = answered && i === question.correctIndex;
          const isWrong = answered && i === picked && !right;
          return (
            <button
              key={option}
              type="button"
              onClick={() => pick(i)}
              aria-pressed={picked === i}
              disabled={answered && !isRight && !isWrong}
              style={{
                textAlign: "left",
                minHeight: 44,
                padding: "10px 14px",
                borderRadius: 12,
                fontSize: 15,
                lineHeight: 1.4,
                cursor: answered ? "default" : "pointer",
                border: `2px solid ${isRight ? "#22c55e" : isWrong ? "#ef4444" : "var(--border)"}`,
                background: isRight
                  ? "rgba(34,197,94,.1)"
                  : isWrong
                    ? "rgba(239,68,68,.08)"
                    : "var(--surface)",
                color:
                  answered && !isRight && !isWrong
                    ? "var(--muted-on-dark)"
                    : "var(--text-on-dark)",
              }}
            >
              {option}
            </button>
          );
        })}
      </div>
      {answered && (
        <div role="status" style={{ marginTop: 12 }}>
          <p
            style={{
              margin: 0,
              fontSize: 14,
              lineHeight: 1.55,
              color: "var(--text-on-dark)",
            }}
          >
            <strong>{right ? "✅ Nice." : "❌ Not quite."}</strong>{" "}
            {question.explanation}
          </p>
          <Link
            href={`/learn/library/${hook.slug}`}
            onClick={() =>
              trackEvent("join_cta_clicked", {
                action: "feed_lesson",
                surface: "feed",
                course: hook.slug,
              })
            }
            style={{
              display: "block",
              marginTop: 12,
              minHeight: 44,
              lineHeight: "44px",
              borderRadius: 12,
              textAlign: "center",
              fontWeight: 700,
              background: "var(--accent)",
              color: "#fff",
              textDecoration: "none",
            }}
          >
            {hook.title} · 60 seconds →
          </Link>
        </div>
      )}
    </aside>
  );
}
