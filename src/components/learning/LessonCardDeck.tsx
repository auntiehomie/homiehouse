"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { buildLessonCards, type LessonCardOptions } from "@/lib/lesson-cards";
import { trackEvent } from "@/lib/analytics-events";
import { getAuthHeaders } from "@/lib/client-auth";
import {
  recordCompletion,
  recordCourseOpened,
  syncCourseCompletion,
} from "@/lib/course-progress";
import type {
  LessonContent,
  LessonQuizQuestion,
} from "@/lib/lesson-client-cache";
import {
  ActionsCard,
  CardBody,
  ConceptCard,
  ExampleCard,
  IntroCard,
  ObjectivesCard,
  QuizCard,
  SummaryCard,
  WhyCard,
} from "./LessonCards";
import styles from "./LessonCardDeck.module.css";

/** Answer slot for the unscored opening question. */
const HOOK = -1;

type DeckLesson = Pick<
  LessonContent,
  "intro" | "concepts" | "practicalExample" | "quickActions" | "summary"
> & { quiz?: LessonQuizQuestion[] };

/**
 * Swipeable card deck for single courses. Uses the same cards (and quiz) as the
 * interactive learning path, without the path's progress and reward logic.
 */
export default function LessonCardDeck({
  deckId,
  title,
  lesson,
  options,
  summaryDisclaimer,
  finish,
}: {
  deckId: string;
  title: string;
  lesson: DeckLesson;
  options?: LessonCardOptions;
  summaryDisclaimer?: string;
  /** Rendered on the final card, after the quiz score. */
  finish?: ReactNode;
}) {
  const cards = useMemo(
    () => buildLessonCards(lesson, { includeComplete: true, ...options }),
    [lesson, options],
  );
  const storageKey = `hh_course_position:${deckId}`;
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<"forward" | "back">("forward");
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const touch = useRef<{ x: number; y: number } | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(storageKey));
      if (Number.isInteger(saved) && saved > 0 && saved < cards.length - 1)
        setIndex(saved);
    } catch {
      /* private mode */
    }
  }, [storageKey, cards.length]);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, String(index));
    } catch {
      /* private mode */
    }
  }, [storageKey, index]);

  const card = cards[Math.min(index, cards.length - 1)];
  const canContinue =
    card.type === "quiz"
      ? checked[card.qIndex] === true
      : card.type === "hook"
        ? checked[HOOK] === true
        : card.type !== "complete";

  const go = useCallback(
    (direction: "forward" | "back") => {
      setDir(direction);
      setIndex((current) => {
        const next = direction === "forward" ? current + 1 : current - 1;
        return Math.max(0, Math.min(cards.length - 1, next));
      });
      frameRef.current?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    },
    [cards.length],
  );

  const restart = () => {
    setAnswers({});
    setChecked({});
    setDir("back");
    setIndex(0);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if ((event.target as HTMLElement).closest("button, a, input, textarea"))
      return;
    if (event.key === "ArrowRight" && canContinue) go("forward");
    if (event.key === "ArrowLeft" && index > 0) go("back");
  };
  const onTouchEnd = (event: React.TouchEvent) => {
    if (!touch.current) return;
    const dx = event.changedTouches[0].clientX - touch.current.x;
    const dy = event.changedTouches[0].clientY - touch.current.y;
    touch.current = null;
    if (Math.abs(dy) > Math.abs(dx) || Math.abs(dx) < 50) return;
    if (dx < 0 && canContinue) go("forward");
    else if (dx > 0 && index > 0) go("back");
  };

  const quizCards = cards.filter((c) => c.type === "quiz");
  const score = quizCards.filter(
    (c) => c.type === "quiz" && answers[c.qIndex] === c.question.correctIndex,
  ).length;
  // Analytics milestones, once per visit. Single courses use the same 75% quiz
  // bar as the interactive path.
  const surface = deckId.startsWith("premium:")
    ? "premium"
    : deckId.endsWith(":quick")
      ? "quick"
      : "library";
  const course = deckId.replace(/^premium:/, "").replace(/:quick$/, "");
  const tracked = useRef({
    started: false,
    completed: false,
    progress: new Set<number>(),
  });
  useEffect(() => {
    if (index > 0 && !tracked.current.started) {
      tracked.current.started = true;
      trackEvent("course_started", { surface, course });
      if (surface === "library") recordCourseOpened(course);
    }
    // Coarse drop-off markers, once each per visit.
    const percent = cards.length > 1 ? (index / (cards.length - 1)) * 100 : 0;
    for (const mark of [25, 50, 75]) {
      if (percent >= mark && !tracked.current.progress.has(mark)) {
        tracked.current.progress.add(mark);
        trackEvent("course_progress", { surface, course, percent: mark });
      }
    }
    if (card.type === "complete" && !tracked.current.completed) {
      tracked.current.completed = true;
      const scorePercent = quizCards.length
        ? Math.round((score / quizCards.length) * 100)
        : null;
      trackEvent("course_completed", { surface, course, score: scorePercent });
      // Full catalog courses count toward "your progress" and the daily streak.
      if (surface === "library" && quizCards.length > 0) {
        recordCompletion(course, score, quizCards.length);
        void syncCourseCompletion(course, score, quizCards.length, getAuthHeaders());
      }
      if (scorePercent !== null && scorePercent >= 75)
        trackEvent("quiz_passed", { surface, course, score: scorePercent });
    }
  }, [
    index,
    card.type,
    cards.length,
    surface,
    course,
    score,
    quizCards.length,
  ]);

  const quizResult =
    card.type === "quiz" && checked[card.qIndex]
      ? {
          right: answers[card.qIndex] === card.question.correctIndex,
          explanation: card.question.explanation,
        }
      : card.type === "hook" && checked[HOOK]
        ? {
            right: answers[HOOK] === card.question.correctIndex,
            explanation: card.question.explanation,
          }
        : null;

  return (
    <section
      ref={frameRef}
      className={styles.deck}
      aria-roledescription="carousel"
      aria-label={`${title} lesson cards`}
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      <div className={styles.progress} aria-hidden="true">
        <div style={{ width: `${((index + 1) / cards.length) * 100}%` }} />
      </div>
      <header className={styles.header}>
        <span className={styles.label}>{card.label}</span>
        <span className={styles.step} aria-live="polite">
          {index + 1} / {cards.length}
        </span>
      </header>

      <div
        className={styles.viewport}
        onTouchStart={(e) => {
          touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={onTouchEnd}
      >
        <div
          key={index}
          className={`${styles.card} ${dir === "forward" ? styles.inRight : styles.inLeft}`}
          role="group"
          aria-roledescription="slide"
          aria-label={`${index + 1} of ${cards.length}: ${card.label}`}
        >
          {card.type === "intro" && <IntroCard content={card.content} />}
          {card.type === "objectives" && <ObjectivesCard items={card.items} />}
          {card.type === "why" && <WhyCard content={card.content} />}
          {card.type === "concept" && (
            <ConceptCard
              title={card.title}
              explanation={card.explanation}
              analogy={card.analogy}
              part={card.part}
              isAnalogy={card.isAnalogy}
              visual={card.visual}
            />
          )}
          {card.type === "example" && <ExampleCard content={card.content} />}
          {card.type === "actions" && <ActionsCard items={card.items} />}
          {card.type === "summary" && (
            <SummaryCard
              content={card.content}
              isNetworkState={options?.isNetworkState}
              disclaimer={summaryDisclaimer}
            />
          )}
          {card.type === "hook" && (
            <QuizCard
              heading="Gut check · not scored"
              question={card.question}
              qIndex={0}
              total={1}
              selected={answers[HOOK] ?? null}
              checked={checked[HOOK] ?? false}
              onSelect={(i) => setAnswers((prev) => ({ ...prev, [HOOK]: i }))}
              onCheck={() => {
                setChecked((prev) => ({ ...prev, [HOOK]: true }));
                trackEvent("hook_answered", {
                  surface,
                  course,
                  correct: answers[HOOK] === card.question.correctIndex,
                });
              }}
            />
          )}
          {card.type === "quiz" && (
            <QuizCard
              question={card.question}
              qIndex={card.qIndex}
              total={card.total}
              selected={answers[card.qIndex] ?? null}
              checked={checked[card.qIndex] ?? false}
              onSelect={(i) =>
                setAnswers((prev) => ({ ...prev, [card.qIndex]: i }))
              }
              onCheck={() =>
                setChecked((prev) => ({ ...prev, [card.qIndex]: true }))
              }
            />
          )}
          {card.type === "complete" && (
            <CardBody>
              <h2 className={styles.doneTitle}>Course complete</h2>
              {quizCards.length > 0 && (
                <p className={styles.score}>
                  Quiz:{" "}
                  <strong>
                    {score} of {quizCards.length}
                  </strong>{" "}
                  correct.{" "}
                  {score === quizCards.length
                    ? "Nice work."
                    : "Swipe back to review the cards you missed."}
                </p>
              )}
              {finish}
              <button
                type="button"
                className={styles.secondary}
                onClick={restart}
              >
                Start over
              </button>
            </CardBody>
          )}
        </div>
      </div>

      <footer className={styles.footer}>
        {quizResult && (
          <div
            className={quizResult.right ? styles.right : styles.wrong}
            role="status"
          >
            <strong>{quizResult.right ? "✅ Correct!" : "❌ Not quite"}</strong>
            <p>{quizResult.explanation}</p>
          </div>
        )}
        <div className={styles.nav}>
          <button
            type="button"
            className={styles.secondary}
            disabled={index === 0}
            onClick={() => go("back")}
          >
            ← Back
          </button>
          {card.type !== "complete" && (
            <button
              type="button"
              className={styles.primary}
              disabled={!canContinue}
              onClick={() => go("forward")}
            >
              {(card.type === "quiz" && !checked[card.qIndex]) ||
              (card.type === "hook" && !checked[HOOK])
                ? "Answer to continue"
                : card.type === "hook"
                  ? "See why →"
                  : index === cards.length - 2
                    ? "Finish →"
                    : "Continue →"}
            </button>
          )}
        </div>
        <p className={styles.hint}>Swipe or use ← → to move between cards</p>
      </footer>
    </section>
  );
}
