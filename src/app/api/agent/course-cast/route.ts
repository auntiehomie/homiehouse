import { NextRequest, NextResponse } from "next/server";
import { createApiLogger } from "@/lib/logger";
import { publishCast } from "@/lib/farcaster-writes";
import { verifyCronSecret } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import {
  claimPostStrict,
  findPostStrict,
  setPostHash,
} from "@/lib/agent-memory";
import {
  COURSE_CAST_REPLY_SOURCE,
  COURSE_CAST_SOURCE,
  courseCastLink,
  detroitClock,
  nextCourseCastStep,
} from "@/lib/course-cast";

const logger = createApiLogger("/agent/course-cast");
export const maxDuration = 30;

const BOT_FID = parseInt(
  process.env.HOMIEHOUSELOL_FID || process.env.APP_FID || "0",
  10,
);

/**
 * Hourly: @thehomie posts the day's course cast from the content calendar at
 * noon Detroit time, then replies with the answer about three hours later.
 * Each step is claimed in agent_posts before publishing, so it happens once.
 * `?dry=1` reports the step without posting.
 */
export async function GET(request: NextRequest) {
  try {
    verifyCronSecret(request, process.env.CRON_SECRET);
    if (!BOT_FID) {
      return NextResponse.json(
        { ok: false, error: "HOMIEHOUSELOL_FID (or APP_FID) not configured" },
        { status: 500 },
      );
    }
    const dryRun = new URL(request.url).searchParams.get("dry") === "1";
    const now = new Date();
    const { date } = detroitClock(now);

    let posted, replied;
    try {
      posted = await findPostStrict(BOT_FID, COURSE_CAST_SOURCE, date);
      replied = await findPostStrict(BOT_FID, COURSE_CAST_REPLY_SOURCE, date);
    } catch (err) {
      logger.error("Skipping course cast — agent memory is unavailable", err);
      return NextResponse.json(
        { ok: false, error: "agent-memory-unavailable" },
        { status: 503 },
      );
    }

    const step = nextCourseCastStep(
      now,
      posted
        ? { castHash: posted.cast_hash, createdAt: posted.created_at }
        : null,
      !!replied,
    );
    if (step.action === "none")
      return NextResponse.json({ ok: true, date, skipped: step.reason });

    const text = step.action === "post" ? step.entry.text : step.entry.followUp;
    if (dryRun) {
      return NextResponse.json({
        ok: true,
        dryRun: true,
        date,
        action: step.action,
        text,
        ...(step.action === "post"
          ? { embed: courseCastLink(step.entry.course) }
          : {}),
      });
    }

    const source =
      step.action === "post" ? COURSE_CAST_SOURCE : COURSE_CAST_REPLY_SOURCE;
    const id = await claimPostStrict({
      fid: BOT_FID,
      text,
      source,
      topic: date,
    });
    const signerKey = process.env.HOMIEHOUSELOL_SIGNER_KEY;
    const result = await publishCast({
      text,
      fid: BOT_FID,
      ...(step.action === "post"
        ? { embeds: [{ url: courseCastLink(step.entry.course) }] }
        : { parentCastHash: step.parentHash, parentCastFid: BOT_FID }),
      ...(signerKey ? { signerPrivateKey: signerKey } : {}),
    });
    await setPostHash(id, result.castHash);
    logger.info("Course cast published", {
      date,
      action: step.action,
      course: step.entry.course,
    });
    return NextResponse.json({
      ok: true,
      date,
      action: step.action,
      castHash: result.castHash,
    });
  } catch (error) {
    return handleApiError(error, "GET /api/agent/course-cast");
  }
}
