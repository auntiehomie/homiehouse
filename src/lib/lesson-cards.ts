import { sceneForText, type LessonScene } from "@/lib/lesson-scene";
import type {
  LessonContent,
  LessonQuizQuestion,
} from "@/lib/lesson-client-cache";

/**
 * One card list for every lesson surface (interactive path, single courses,
 * premium modules) so they all read as the same swipeable deck.
 */
export type LessonCardDef =
  | { type: "intro"; label: string; content: string }
  | { type: "objectives"; label: string; items: string[] }
  | { type: "why"; label: string; content: string }
  | {
      type: "concept";
      label: string;
      title: string;
      explanation: string;
      analogy?: string;
      part: number;
      isAnalogy?: boolean;
      visual?: LessonScene;
    }
  | { type: "example"; label: string; content: string }
  | { type: "actions"; label: string; items: string[] }
  | { type: "summary"; label: string; content: string }
  | {
      type: "quiz";
      label: string;
      question: LessonQuizQuestion;
      qIndex: number;
      total: number;
    }
  | { type: "hook"; label: string; question: LessonQuizQuestion }
  | { type: "complete"; label: string };

export function splitIntoSentences(text: string): string[] {
  const safeText = typeof text === "string" ? text : "";
  return safeText
    .replace(/([.!?])\s+/g, "$1|||")
    .split("|||")
    .map((s) => s.trim())
    .filter(Boolean);
}

export interface LessonCardOptions {
  whyItMatters?: string;
  objectives?: string[];
  isNetworkState?: boolean;
  includeQuiz?: boolean;
  includeComplete?: boolean;
  /** Open with this question before any teaching. Not scored. */
  hook?: LessonQuizQuestion;
}

type CardLesson = Pick<
  LessonContent,
  "intro" | "practicalExample" | "quickActions" | "summary"
> & {
  concepts: LessonContent["concepts"];
  quiz?: LessonQuizQuestion[];
};

export function buildLessonCards(
  lesson: CardLesson,
  options: LessonCardOptions = {},
): LessonCardDef[] {
  const { includeQuiz = true, includeComplete = true } = options;
  const cards: LessonCardDef[] = [];
  if (options.hook)
    cards.push({ type: "hook", label: "Quick check", question: options.hook });
  if (lesson.intro?.trim())
    cards.push({ type: "intro", label: "Introduction", content: lesson.intro });
  if (options.objectives?.length)
    cards.push({
      type: "objectives",
      label: "What You Will Learn",
      items: options.objectives,
    });
  if (options.whyItMatters?.trim())
    cards.push({
      type: "why",
      label: "Why It Matters",
      content: options.whyItMatters,
    });
  lesson.concepts.forEach((c, i) => {
    const base = `Concept ${i + 1} of ${lesson.concepts.length}`;
    const sentences = splitIntoSentences(c.explanation);
    // Distribute sentences into up to 4 text chunks so each card's visual
    // explains exactly the text on that card.
    const numChunks = Math.min(4, Math.max(1, sentences.length));
    const chunkSize = Math.max(1, Math.ceil(sentences.length / numChunks));
    const textChunks: string[] = [];
    for (let s = 0; s < sentences.length; s += chunkSize)
      textChunks.push(sentences.slice(s, s + chunkSize).join(" "));
    const total = textChunks.length + (c.analogy ? 1 : 0);
    textChunks.forEach((text, idx) => {
      cards.push({
        type: "concept",
        label: `${base} · ${idx + 1}/${total}`,
        title: c.title,
        explanation: text,
        part: idx + 1,
        isAnalogy: false,
        visual: sceneForText(c.visuals, text),
      });
    });
    if (c.analogy)
      cards.push({
        type: "concept",
        label: `${base} · ${total}/${total}`,
        title: c.title,
        explanation: "",
        analogy: c.analogy,
        part: total,
        isAnalogy: true,
      });
  });
  if (lesson.practicalExample?.trim())
    cards.push({
      type: "example",
      label: options.isNetworkState
        ? "Fictional Exercise"
        : "Real-World Example",
      content: lesson.practicalExample,
    });
  if (lesson.quickActions?.length)
    cards.push({
      type: "actions",
      label: "Try It Now",
      items: lesson.quickActions,
    });
  if (lesson.summary?.trim())
    cards.push({
      type: "summary",
      label: "Key Takeaway",
      content: lesson.summary,
    });
  const quiz = includeQuiz ? (lesson.quiz ?? []) : [];
  quiz.forEach((q, i) =>
    cards.push({
      type: "quiz",
      label: `Question ${i + 1} of ${quiz.length}`,
      question: q,
      qIndex: i,
      total: quiz.length,
    }),
  );
  if (includeComplete) cards.push({ type: "complete", label: "Complete" });
  return cards;
}
