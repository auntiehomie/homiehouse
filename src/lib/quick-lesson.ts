import { CURATED_CURRICULUM } from "./curated-curriculum";
import { splitIntoSentences } from "./lesson-cards";
import type { LessonQuizQuestion } from "./lesson-client-cache";

type Curated = (typeof CURATED_CURRICULUM)[number];

/** The question a course opens with: its first quiz question. */
export function lessonHook(
  lesson: Pick<Curated, "quiz">,
): LessonQuizQuestion | undefined {
  return lesson.quiz?.[0];
}

/**
 * A 60-second version of a course: the opening question, the first idea in
 * two short cards, and the takeaway. The full course stays one tap away.
 */
export function quickLesson(lesson: Curated) {
  const first = lesson.concepts[0];
  const sentences = first
    ? splitIntoSentences(first.explanation).slice(0, 2)
    : [];
  return {
    intro: "",
    concepts: first
      ? [{ ...first, explanation: sentences.join(" "), analogy: undefined }]
      : [],
    practicalExample: "",
    quickActions: [] as string[],
    summary: lesson.summary,
    quiz: [] as LessonQuizQuestion[],
  };
}

export type DailyHook = {
  slug: string;
  title: string;
  question: LessonQuizQuestion;
};

/** One course hook per UTC day, rotating through every curated course that has a quiz. */
export function dailyHook(date = new Date()): DailyHook | undefined {
  const pool = CURATED_CURRICULUM.filter((entry) => lessonHook(entry));
  if (!pool.length) return undefined;
  const day = Math.floor(date.getTime() / 86_400_000);
  const entry = pool[day % pool.length];
  return {
    slug: entry.module.id,
    title: entry.module.title,
    question: lessonHook(entry)!,
  };
}
