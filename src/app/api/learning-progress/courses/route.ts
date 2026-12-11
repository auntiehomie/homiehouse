import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyFarcasterSignerAuth } from "@/lib/auth";
import { AuthError } from "@/lib/errors";
import { getStreak, recordActivity } from "@/lib/learning-streak";
import { CURATED_MODULES } from "@/lib/curated-curriculum";

/**
 * Catalog course completions for a signed-in learner, so progress follows
 * them across devices and finishing a course counts toward the daily streak.
 * Completions earn no HH2 here; rewards still go through /api/learning-completion.
 */

const COURSE_IDS = new Set(CURATED_MODULES.map((module) => module.id));

const CREATE_SQL = `
  CREATE TABLE IF NOT EXISTS course_completions (
    fid          BIGINT     NOT NULL,
    course_id    TEXT        NOT NULL,
    score        INTEGER     NOT NULL CHECK (score >= 0),
    total        INTEGER     NOT NULL CHECK (total > 0),
    completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (fid, course_id)
  )
`;

function authFailure(error: unknown) {
  if (error instanceof AuthError) {
    return NextResponse.json(
      { ok: false, error: error.message },
      { status: error.status },
    );
  }
  return NextResponse.json(
    { ok: false, error: "Authentication required" },
    { status: 401 },
  );
}

type Row = {
  course_id: string;
  score: number;
  total: number;
  completed_at: string | Date;
};

function toMap(rows: Row[]) {
  return Object.fromEntries(
    rows.map((row) => [
      row.course_id,
      {
        score: row.score,
        total: row.total,
        at: new Date(row.completed_at).toISOString(),
      },
    ]),
  );
}

// GET /api/learning-progress/courses?fid=123 — your own completions and streak.
export async function GET(req: NextRequest) {
  let authFid: number;
  try {
    authFid = await verifyFarcasterSignerAuth(req);
  } catch (error) {
    return authFailure(error);
  }
  const fid = Number(new URL(req.url).searchParams.get("fid"));
  if (!Number.isSafeInteger(fid) || fid <= 0) {
    return NextResponse.json(
      { ok: false, error: "fid required" },
      { status: 400 },
    );
  }
  if (fid !== authFid) {
    return NextResponse.json(
      { ok: false, error: "FID does not match authenticated user" },
      { status: 403 },
    );
  }
  try {
    const db = getDb();
    await db.query(CREATE_SQL);
    const [{ rows }, streak] = await Promise.all([
      db.query(
        "SELECT course_id, score, total, completed_at FROM course_completions WHERE fid = $1",
        [fid],
      ),
      getStreak(fid),
    ]);
    return NextResponse.json({
      ok: true,
      completions: toMap(rows as Row[]),
      streak,
    });
  } catch (err) {
    console.error("[learning-progress/courses] GET error:", err);
    return NextResponse.json(
      { ok: false, error: "Database error" },
      { status: 500 },
    );
  }
}

// POST /api/learning-progress/courses  { courseId, score, total }
export async function POST(req: NextRequest) {
  let fid: number;
  try {
    fid = await verifyFarcasterSignerAuth(req);
  } catch (error) {
    return authFailure(error);
  }
  let body: { courseId?: unknown; score?: unknown; total?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request body" },
      { status: 400 },
    );
  }
  const { courseId, score, total } = body;
  if (
    typeof courseId !== "string" ||
    !COURSE_IDS.has(courseId) ||
    !Number.isInteger(total) ||
    (total as number) < 1 ||
    (total as number) > 20 ||
    !Number.isInteger(score) ||
    (score as number) < 0 ||
    (score as number) > (total as number)
  ) {
    return NextResponse.json(
      { ok: false, error: "Invalid course completion" },
      { status: 400 },
    );
  }
  try {
    const db = getDb();
    await db.query(CREATE_SQL);
    // Keep the best score; a retake never lowers it.
    await db.query(
      `INSERT INTO course_completions (fid, course_id, score, total)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (fid, course_id) DO UPDATE SET
         score = EXCLUDED.score, total = EXCLUDED.total, completed_at = NOW()
       WHERE EXCLUDED.score::float / EXCLUDED.total > course_completions.score::float / course_completions.total`,
      [fid, courseId, score, total],
    );
    const streak = await recordActivity(fid);
    const { rows } = await db.query(
      "SELECT course_id, score, total, completed_at FROM course_completions WHERE fid = $1",
      [fid],
    );
    return NextResponse.json({
      ok: true,
      completions: toMap(rows as Row[]),
      streak,
    });
  } catch (err) {
    console.error("[learning-progress/courses] POST error:", err);
    return NextResponse.json(
      { ok: false, error: "Database error" },
      { status: 500 },
    );
  }
}
