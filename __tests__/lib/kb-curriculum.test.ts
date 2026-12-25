import knowledgeBase from "@/content/knowledge-base/articles.json";
import { getKBModulesForTrack } from "@/lib/kb-curriculum";

it("turns repository AI sources into beginner modules with source links and takeaways", async () => {
  const modules = await getKBModulesForTrack("ai", "beginner", 6);
  expect(modules.length).toBeGreaterThan(0);
  expect(modules.length).toBeLessThanOrEqual(6);
  // The article may fall outside the top six as the corpus grows.
  const allAiModules = await getKBModulesForTrack(
    "ai",
    "beginner",
    knowledgeBase.articles.length,
  );
  const agents = allAiModules.find(
    (module) => module.title === "Building effective agents",
  );
  expect(agents).toMatchObject({
    sourceUrl: "https://www.anthropic.com/research/building-effective-agents",
    difficulty: "beginner",
    tags: expect.arrayContaining(["ai", "agents"]),
  });
  expect(agents?.objectives.length).toBeGreaterThanOrEqual(2);
  expect(agents?.description).toContain("predetermined workflows");
});

it("selects topic-specific sources for creator and general learning tracks", async () => {
  const creatorModules = await getKBModulesForTrack("creator", "intermediate");
  expect(creatorModules.length).toBeGreaterThan(0);
  expect(
    creatorModules.some((module) =>
      /Zora|creator coin|NFT/i.test(module.title),
    ),
  ).toBe(true);
  expect(
    creatorModules.every(
      (module) =>
        module.difficulty === "intermediate" &&
        module.sourceUrl?.startsWith("https://"),
    ),
  ).toBe(true);

  const allModules = await getKBModulesForTrack("all", "advanced", 3);
  expect(allModules).toHaveLength(3);
  expect(allModules.every((module) => module.difficulty === "advanced")).toBe(
    true,
  );
});

it("keeps the corpus curated and complete enough for module generation", () => {
  const ids = knowledgeBase.articles.map((article) => article.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(knowledgeBase.articles.length).toBeGreaterThanOrEqual(25);
  expect(
    knowledgeBase.articles.every(
      (article) =>
        article.url.startsWith("https://") &&
        article.summary.trim().length > 0 &&
        article.learningPoints.length >= 2,
    ),
  ).toBe(true);
});

it("turns newly curated Hypersnap sources into source-linked beginner lessons", async () => {
  const modules = await getKBModulesForTrack(
    "decentralization",
    "beginner",
    knowledgeBase.articles.length,
  );
  const module = modules.find(
    (item) => item.title === "Trending feeds follow the metrics generation",
  );
  expect(module).toMatchObject({
    sourceUrl: "https://hypersnap.org/updates",
    sourcePublisher: "Hypersnap",
    sourcePublishedAt: "2026-11-06",
    sourceCaveats: expect.stringContaining("not proof"),
    difficulty: "beginner",
    tags: expect.arrayContaining(["hypersnap", "decentralized-social"]),
  });
  expect(module?.objectives).toEqual(
    expect.arrayContaining([expect.stringContaining("merged source code")]),
  );
});

it("turns the Ethereum Foundation roadmap into a dated, caveated beginner lesson", async () => {
  const modules = await getKBModulesForTrack(
    "decentralization",
    "beginner",
    knowledgeBase.articles.length,
  );
  const module = modules.find(
    (item) =>
      item.id ===
      "kb-ef-protocol-current-emerging-priorities-2026-ef-protocol-current-and-emerging-priorities",
  );
  expect(module).toMatchObject({
    sourceUrl: "https://blog.ethereum.org/2026/09/07/protocol-priorities",
    sourceAuthor: "Ethereum Foundation Protocol Cluster",
    sourcePublisher: "Ethereum Foundation Blog",
    sourcePublishedAt: "2026-09-07",
    sourceCaveats: expect.stringContaining("guarantee of delivery"),
    difficulty: "beginner",
    tags: expect.arrayContaining([
      "ethereum",
      "zk-rollup",
      "protect-the-protocol",
    ]),
  });
  expect(module?.objectives).toEqual(
    expect.arrayContaining([
      expect.stringContaining("research direction"),
      expect.stringContaining("Post-quantum"),
    ]),
  );
});

it("surfaces the newly published PQAI source in both decentralization and general learning", async () => {
  const expected = {
    sourceArticleId: "pqai-0-preparing-ethereum-post-quantum-post-ai",
    sourceUrl: "https://blog.ethereum.org/2026/11/23/pqai-0",
    sourceAuthor: "Kev Wedderburn",
    sourcePublisher: "Ethereum Foundation Blog",
    sourcePublishedAt: "2026-11-23",
    sourceCaveats: expect.stringContaining("not an independent forecast"),
    difficulty: "beginner",
    tags: expect.arrayContaining(["ethereum", "post-quantum"]),
  };
  const decentralizationModules = await getKBModulesForTrack(
    "decentralization",
    "beginner",
    knowledgeBase.articles.length,
  );
  const generalModules = await getKBModulesForTrack(
    "all",
    "beginner",
    knowledgeBase.articles.length,
  );
  const module = decentralizationModules.find(
    (item) => item.sourceArticleId === expected.sourceArticleId,
  );
  expect(module).toMatchObject(expected);
  expect(
    generalModules.find(
      (item) => item.sourceArticleId === expected.sourceArticleId,
    ),
  ).toMatchObject(expected);
  expect(module?.objectives).toEqual(
    expect.arrayContaining([
      expect.stringContaining("early specification"),
      expect.stringContaining("devnet"),
    ]),
  );
});

describe("matching sources to the learner’s level", () => {
  const levelOf = (id?: string) =>
    knowledgeBase.articles.find((article) => article.id === id)?.level;

  it("opens beginner and advanced paths with sources written at that level", async () => {
    for (const track of ["ai", "creator", "decentralization", "all"]) {
      const [first] = await getKBModulesForTrack(track, "beginner");
      expect(levelOf(first.sourceArticleId)).toBe("beginner");
    }
    for (const track of ["ai", "decentralization", "all"]) {
      const [first] = await getKBModulesForTrack(track, "advanced");
      expect(levelOf(first.sourceArticleId)).toBe("advanced");
    }
  });

  it("matches whole tag words, so cryptography articles stay out of the finance track", async () => {
    const modules = await getKBModulesForTrack(
      "finance",
      "beginner",
      knowledgeBase.articles.length,
    );
    expect(modules.length).toBeGreaterThan(0);
    expect(modules.map((module) => module.sourceArticleId)).not.toContain(
      "google-chrome-keeping-https-connections-safe",
    );
  });
});
