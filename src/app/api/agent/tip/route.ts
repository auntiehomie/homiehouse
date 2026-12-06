import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/ratelimit";
import { createApiLogger } from "@/lib/logger";
import { fetchTrendingFeed } from "@/lib/hypersnap";
import { publishCast } from "@/lib/farcaster-writes";
import { verifyCronSecret } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import {
  buildFullMemoryContext,
  savePost,
  getRecentPostsStrict,
} from "@/lib/agent-memory";
import { llmChat } from "@/lib/llm";
import { splitAgentCasts, tooSimilar, writeAgentPost } from "@/lib/agent-post";
import { publishCastParts } from "@/lib/cast-text";
import { fetchCryptoNews } from "@/lib/ai/news";
import {
  buildPostSystem,
  pickKnowledgePostMode,
  postInstruction,
  type PostMode,
  type KBArticle,
} from "@/lib/ai/persona";
import { pickFreshKBArticle, pickKBArticleForPosting } from "@/lib/kb-sync";
import { COURSE_CAST_SOURCES } from "@/lib/course-cast";

const logger = createApiLogger("/agent/tip");
export const maxDuration = 60;

const HOMIEHOUSELOL_FID = parseInt(
  process.env.HOMIEHOUSELOL_FID || process.env.APP_FID || "0",
  10,
);

const RELEVANCE_SYSTEM = `You filter trending social posts for ones relevant to crypto, DeFi, NFTs, tokens, wallets, security, blockchain, AI/agents, or web3/decentralization. Given a numbered list of cast texts, return ONLY a JSON array of the 0-based indices that are relevant, e.g. [0,2,5]. Return [] if none. No other text.`;

/** Ask the LLM which trending casts are on-topic, then return the most-engaged one. */
async function pickRelevantTrend(casts: any[]): Promise<any | null> {
  if (!casts.length) return null;
  const castList = casts
    .slice(0, 20)
    .map((c: any, i: number) => `[${i}] ${(c.text || "").slice(0, 120)}`)
    .join("\n");

  try {
    const { message } = await llmChat({
      messages: [
        { role: "system", content: RELEVANCE_SYSTEM },
        { role: "user", content: castList },
      ],
      maxTokens: 64,
      temperature: 0,
    });
    const raw = (message.content || "")
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```\s*$/, "")
      .trim();
    const indices: number[] = JSON.parse(raw);
    if (!Array.isArray(indices) || !indices.length) return null;

    const candidates = indices
      .filter((i) => i >= 0 && i < casts.length)
      .map((i) => casts[i])
      .sort((a: any, b: any) => {
        const engA = (a.reactions?.likes_count || 0) + (a.replies?.count || 0);
        const engB = (b.reactions?.likes_count || 0) + (b.replies?.count || 0);
        return engB - engA;
      });
    return candidates[0] ?? null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  try {
    const ip =
      request.headers.get("x-forwarded-for") ||
      request.headers.get("x-real-ip") ||
      "unknown";
    const { success: rateLimitOk } = await rateLimit(
      `agent-tip:${ip}`,
      20,
      3600,
    );
    if (!rateLimitOk) {
      return NextResponse.json({ error: "Rate limited" }, { status: 429 });
    }

    verifyCronSecret(request, process.env.CRON_SECRET);

    if (!HOMIEHOUSELOL_FID) {
      return NextResponse.json(
        { ok: false, error: "HOMIEHOUSELOL_FID (or APP_FID) not configured" },
        { status: 500 },
      );
    }

    // Recent-post history protects mode rotation and duplicate checks. Do not
    // publish if this read fails; an empty fallback would disable both safeguards.
    let recentPosts: Awaited<ReturnType<typeof getRecentPostsStrict>>;
    try {
      // Scheduled course casts are not autonomous posts: keep them out of cadence and rotation.
      recentPosts = await getRecentPostsStrict(
        HOMIEHOUSELOL_FID,
        12,
        COURSE_CAST_SOURCES,
      );
    } catch (err) {
      logger.error(
        "Skipping autonomous post — recent-post memory is unavailable",
        err,
      );
      return NextResponse.json(
        { ok: false, error: "agent-memory-unavailable" },
        { status: 503 },
      );
    }

    // The daily cron checks eligibility, while this persisted-post guard enforces
    // a true 72-hour minimum between autonomous Farcaster posts. Dry runs remain
    // available for review without consuming or changing the live cadence.
    const dryRun = new URL(request.url).searchParams.get("dry") === "1";
    const autonomousPostSources = new Set([
      "tip",
      "question",
      "culture",
      "deep-dive",
      "trend-take",
      "news-take",
      "chill",
    ]);
    const lastAutonomousPost = recentPosts.find((post) =>
      autonomousPostSources.has(post.source),
    );
    if (!dryRun && lastAutonomousPost) {
      const lastPostedAt = Date.parse(lastAutonomousPost.created_at);
      if (!Number.isFinite(lastPostedAt)) {
        logger.error(
          "Skipping autonomous post — last-post cadence timestamp is invalid",
        );
        return NextResponse.json(
          { ok: false, error: "agent-cadence-history-invalid" },
          { status: 503 },
        );
      }
      const nextEligibleAt = lastPostedAt + 72 * 60 * 60 * 1000;
      if (Date.now() < nextEligibleAt) {
        return NextResponse.json({
          ok: true,
          skipped: "three-day-cadence",
          nextEligibleAt: new Date(nextEligibleAt).toISOString(),
        });
      }
    }

    // Memory keeps the agent from repeating itself and biases toward what landed.
    const memoryContext = await buildFullMemoryContext(HOMIEHOUSELOL_FID);
    const system = buildPostSystem(memoryContext);

    // Avoid the last mode and recently used articles, and reject similar drafts.
    const recentTexts = recentPosts.map((p) => p.text).filter(Boolean);
    const recentTopics = recentPosts.map((p) => p.topic || "").filter(Boolean);
    const lastSource = recentPosts[0]?.source as PostMode | undefined;
    const lastMode: PostMode | null =
      lastSource === "tip" ||
      lastSource === "trend-take" ||
      lastSource === "news-take" ||
      lastSource === "chill" ||
      lastSource === "question" ||
      lastSource === "culture" ||
      lastSource === "deep-dive"
        ? lastSource
        : null;

    let chosen = pickKnowledgePostMode(lastMode);

    // If the chosen mode reacts to a trend, resolve one — else fall back to a tip.
    let trend: { author: string; text: string } | undefined;
    if (chosen.needsTrend) {
      let trendCast: any = null;
      try {
        const trendData = await fetchTrendingFeed({ limit: 20 });
        const casts: any[] = trendData?.casts ?? trendData?.data?.casts ?? [];
        trendCast = await pickRelevantTrend(casts);
      } catch (err: any) {
        logger.warn("Trend fetch failed", err);
      }
      if (trendCast) {
        trend = {
          author: trendCast.author?.username || "someone",
          text: (trendCast.text || "").slice(0, 300),
        };
      } else {
        logger.info("No relevant trend — falling back to tip mode");
        chosen = {
          mode: "tip",
          weight: 0,
          needsTrend: false,
          needsNews: false,
          needsKB: false,
        };
      }
    }

    // If the chosen mode wants a real news story, resolve one via Perplexity's
    // web-search-backed sonar model — else fall back to a tip (same pattern as
    // the trend fallback above, and gracefully covers a missing PERPLEXITY_API_KEY).
    let news:
      | { headline: string; summary: string; source?: string }
      | undefined;
    if (chosen.needsNews) {
      const article = await fetchCryptoNews();
      if (article) {
        news = article;
      } else {
        logger.info("No crypto news found — falling back to tip mode");
        chosen = {
          mode: "tip",
          weight: 0,
          needsTrend: false,
          needsNews: false,
          needsKB: false,
        };
      }
    }

    let kbArticle: KBArticle | undefined;
    if (chosen.needsKB) {
      const dbArticle = await pickKBArticleForPosting(recentTopics);
      if (dbArticle) {
        kbArticle = {
          title: dbArticle.title,
          summary: dbArticle.summary || "",
          source: dbArticle.source || undefined,
          tags: dbArticle.tags,
          learningPoints: dbArticle.learning_points || [],
          url: dbArticle.url || undefined,
        };
      }
    }
    if (!kbArticle) {
      logger.warn(
        "Skipping autonomous post — no synced knowledge-base article is available",
      );
      return NextResponse.json(
        { ok: false, error: "knowledge-base-unavailable" },
        { status: 503 },
      );
    }

    let topic = kbArticle.title;
    // At most one Learning Hub invitation among four recent posts.
    const promoteLearning = !recentTexts
      .slice(0, 3)
      .some((text) => /homiehouse\.app\/learn|learning hub/i.test(text));
    let content = await writeAgentPost(
      system,
      postInstruction(chosen.mode, {
        topic,
        trend,
        news,
        kbArticle,
        promoteLearning,
      }),
    );

    // Retry near-duplicates with a fresh article and an explicit variation nudge.
    if (content && tooSimilar(content, recentTexts)) {
      logger.info("First draft too similar to a recent post — retrying");
      if (chosen.needsKB) {
        const retryArticle = await pickFreshKBArticle([
          ...recentTopics,
          kbArticle?.title || "",
        ]);
        if (retryArticle) {
          topic = retryArticle.title;
          kbArticle = {
            title: retryArticle.title,
            summary: retryArticle.summary || "",
            source: retryArticle.source || undefined,
            tags: retryArticle.tags,
            learningPoints: retryArticle.learning_points || [],
            url: retryArticle.url || undefined,
          };
        }
      }
      const retryInstruction =
        postInstruction(chosen.mode, {
          topic,
          trend,
          news,
          kbArticle,
          promoteLearning,
        }) +
        "\n\nIMPORTANT: you very recently posted something almost identical. Say something clearly DIFFERENT — different angle, different wording, different point.";
      const retry = await writeAgentPost(system, retryInstruction);
      if (retry) content = retry;
    }

    if (!content) throw new Error("LLM returned an empty post");

    // Still a near-duplicate? Skip this run rather than post a repeat.
    if (tooSimilar(content, recentTexts)) {
      logger.info("Skipping — still too similar to a recent post");
      return NextResponse.json({
        ok: true,
        skipped: "duplicate",
        mode: chosen.mode,
        content,
      });
    }

    const casts = splitAgentCasts(content);
    if (!casts.length) throw new Error("LLM returned no publishable casts");
    if (dryRun) {
      return NextResponse.json({
        ok: true,
        dryRun: true,
        mode: chosen.mode,
        content,
        casts,
      });
    }

    const signerKey = process.env.HOMIEHOUSELOL_SIGNER_KEY;
    const progress = { hashes: [] as string[] };
    try {
      await publishCastParts(casts, progress, async (text, parentHash) => {
        const result = await publishCast({
          text,
          fid: HOMIEHOUSELOL_FID,
          ...(parentHash
            ? { parentCastHash: parentHash, parentCastFid: HOMIEHOUSELOL_FID }
            : {}),
          ...(signerKey ? { signerPrivateKey: signerKey } : {}),
        });
        await savePost({
          fid: HOMIEHOUSELOL_FID,
          castHash: result.castHash,
          text,
          source: chosen.mode,
          topic,
        });
        return result;
      });
    } catch (error) {
      if (!progress.hashes.length) throw error;
      logger.error("Cast thread stopped after partial publication", error);
      return NextResponse.json(
        {
          ok: false,
          error: "partial-cast-thread",
          castHash: progress.hashes[0],
          published: progress.hashes.length,
          total: casts.length,
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      ok: true,
      mode: chosen.mode,
      ...(casts.length > 1 ? { threaded: true, casts: casts.length } : {}),
      content: casts[0],
      castHash: progress.hashes[0],
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logger.error("Unhandled error", error);
    return handleApiError(error, "GET /agent/tip");
  }
}
