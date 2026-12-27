import { FRONTIER_CURRICULUM, NEW_COURSE_IDS } from "@/lib/frontier-curriculum";
import {
  CURATED_CURRICULUM,
  catalogSection,
  getCuratedLesson,
} from "@/lib/curated-curriculum";
import { botCourseLink, matchCourse } from "@/lib/course-match";

describe("frontier curriculum", () => {
  it("adds complete, uniquely addressed courses to the catalog", () => {
    const ids = CURATED_CURRICULUM.map(({ module }) => module.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const lesson of FRONTIER_CURRICULUM) {
      expect(getCuratedLesson(lesson.module.id)).toBe(lesson);
      expect(lesson.concepts.length).toBeGreaterThanOrEqual(3);
      expect(lesson.quickActions).toHaveLength(3);
      expect(lesson.quiz.length).toBeGreaterThanOrEqual(3);
      for (const q of lesson.quiz) {
        expect(q.options).toHaveLength(4);
        expect(q.options[q.correctIndex]).toBeTruthy();
      }
      for (const source of lesson.sources)
        expect(source.url).toMatch(/^https:\/\//);
      for (const related of lesson.relatedLessons ?? [])
        expect(getCuratedLesson(related)).toBeDefined();
    }
  });

  it("marks only real courses as new", () => {
    for (const id of NEW_COURSE_IDS) expect(getCuratedLesson(id)).toBeDefined();
  });

  it("puts each new course on its own shelf", () => {
    const shelf = (id: string) =>
      catalogSection(getCuratedLesson(id)!.module.tags);
    expect(shelf("post-quantum-basics")).toBe("frontier");
    expect(shelf("who-keeps-your-casts")).toBe("frontier");
    expect(shelf("creator-first-100-fans")).toBe("creator");
    expect(shelf("defi-first-swap")).toBe("defi");
    expect(shelf("how-language-models-answer")).toBe("ai");
    expect(shelf("wallet-basics")).toBe("safety");
    expect(shelf("network-states-foundations")).toBe("network");
  });
});

describe("matchCourse", () => {
  it("links questions to the course that covers them", () => {
    expect(matchCourse("will quantum computers break bitcoin?")).toBe(
      "post-quantum-basics",
    );
    expect(
      matchCourse("what is hypersnap and how is it different from snapchain?"),
    ).toBe("who-keeps-your-casts");
    expect(matchCourse("why did my swap have so much slippage?")).toBe(
      "defi-first-swap",
    );
    expect(matchCourse("how do I grow as a creator here?")).toBe(
      "creator-first-100-fans",
    );
    expect(matchCourse("why does chatgpt hallucinate?")).toBe(
      "how-language-models-answer",
    );
    expect(matchCourse("is this airdrop a scam?")).toBe("scam-defense");
  });

  it("leaves unrelated questions alone", () => {
    expect(matchCourse("what should I cook tonight?")).toBeUndefined();
  });

  it("tags bot links as their own campaign", () => {
    expect(botCourseLink("wallet-basics")).toBe(
      "https://homiehouse.app/learn/library/wallet-basics?utm_source=farcaster&utm_medium=bot_reply&utm_campaign=thehomie&utm_content=wallet-basics",
    );
  });
});
