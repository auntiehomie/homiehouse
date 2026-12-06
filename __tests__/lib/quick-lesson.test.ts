import { CURATED_CURRICULUM } from "@/lib/curated-curriculum";
import { buildLessonCards } from "@/lib/lesson-cards";
import { dailyHook, lessonHook, quickLesson } from "@/lib/quick-lesson";

const wallet = CURATED_CURRICULUM.find(
  (entry) => entry.module.id === "wallet-basics",
)!;

describe("quick lessons", () => {
  it("opens with the course question and stays to a handful of cards", () => {
    const cards = buildLessonCards(quickLesson(wallet), {
      hook: lessonHook(wallet),
    });
    expect(cards[0]).toMatchObject({ type: "hook", question: wallet.quiz[0] });
    expect(cards.filter((c) => c.type === "quiz")).toHaveLength(0);
    expect(cards.length).toBeLessThanOrEqual(5);
    expect(cards.at(-2)).toMatchObject({ type: "summary" });
  });

  it("is much shorter than the full course", () => {
    const full = buildLessonCards(wallet, {
      hook: lessonHook(wallet),
      objectives: wallet.module.objectives,
      whyItMatters: wallet.module.whyItMatters,
    });
    const quick = buildLessonCards(quickLesson(wallet), {
      hook: lessonHook(wallet),
    });
    expect(full[0].type).toBe("hook");
    expect(quick.length * 3).toBeLessThan(full.length);
  });

  it("rotates the feed question daily through every course", () => {
    const day = 86_400_000;
    const seen = new Set(
      Array.from(
        { length: CURATED_CURRICULUM.length },
        (_, i) => dailyHook(new Date(i * day))!.slug,
      ),
    );
    expect(seen.size).toBe(CURATED_CURRICULUM.length);
    expect(dailyHook(new Date(5 * day + 1000))).toEqual(
      dailyHook(new Date(5 * day)),
    );
  });
});
