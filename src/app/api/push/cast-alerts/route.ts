import { NextRequest, NextResponse } from 'next/server';
import { rateLimit } from '@/lib/ratelimit';
import { getDb } from '@/lib/db';
import { verifyFarcasterSignerAuth } from '@/lib/auth';
import { AuthError } from '@/lib/errors';
import { ensureCastAlertTable, ensurePushTable, MAX_CAST_ALERTS } from '@/lib/push-storage';

// Profile 🔔: push the signed-in account when a specific person casts.
// GET    /api/push/cast-alerts?target=<fid>  -> { enabled, count, max }
// POST   /api/push/cast-alerts  { targetFid } -> turn on
// DELETE /api/push/cast-alerts  { targetFid } -> turn off

function parseFid(value: unknown): number | null {
  const fid = typeof value === 'string' ? Number(value) : value;
  return typeof fid === 'number' && Number.isSafeInteger(fid) && fid > 0 ? fid : null;
}

async function limited(req: NextRequest, fid: number) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const [byIp, byFid] = await Promise.all([
    rateLimit(`push-cast-alerts:ip:${ip}`, 60, 60),
    rateLimit(`push-cast-alerts:fid:${fid}`, 60, 60),
  ]);
  return !byIp.success || !byFid.success;
}

function failure(err: unknown, method: string) {
  if (err instanceof AuthError) return NextResponse.json({ error: err.message }, { status: err.status });
  console.error(`[push/cast-alerts] ${method} error:`, err);
  return NextResponse.json({ error: 'Could not update cast alerts' }, { status: 500 });
}

export async function GET(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, 'read:all');
    if (await limited(req, fid)) return NextResponse.json({ error: 'Rate limited' }, { status: 429 });
    const target = parseFid(req.nextUrl.searchParams.get('target'));
    if (!target) return NextResponse.json({ error: 'target fid required' }, { status: 400 });
    const db = getDb();
    await ensureCastAlertTable(db);
    const { rows } = await db.query(
      `SELECT COUNT(*)::int AS count, BOOL_OR(target_fid = $2) AS enabled FROM push_cast_alerts WHERE user_fid = $1`,
      [fid, target],
    );
    return NextResponse.json(
      { enabled: !!rows[0]?.enabled, count: rows[0]?.count ?? 0, max: MAX_CAST_ALERTS },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) { return failure(err, 'GET'); }
}

export async function POST(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, 'write:profile');
    if (await limited(req, fid)) return NextResponse.json({ error: 'Rate limited' }, { status: 429 });
    const target = parseFid((await req.json().catch(() => null))?.targetFid);
    if (!target) return NextResponse.json({ error: 'targetFid required' }, { status: 400 });
    if (target === fid) return NextResponse.json({ error: 'You cannot get alerts for your own casts' }, { status: 400 });
    const db = getDb();
    await ensureCastAlertTable(db);
    // Insert only while under the cap (counted in the same statement).
    const { rows } = await db.query(
      `INSERT INTO push_cast_alerts (user_fid, target_fid)
       SELECT $1, $2 WHERE (SELECT COUNT(*) FROM push_cast_alerts WHERE user_fid = $1) < $3
       ON CONFLICT (user_fid, target_fid) DO UPDATE SET user_fid = EXCLUDED.user_fid
       RETURNING target_fid`,
      [fid, target, MAX_CAST_ALERTS],
    );
    if (!rows.length) {
      return NextResponse.json({ error: `You can turn on alerts for up to ${MAX_CAST_ALERTS} people` }, { status: 409 });
    }
    // Start from now so a new bell doesn't replay that person's older casts.
    await ensurePushTable(db);
    await db.query(
      `UPDATE push_subscriptions SET last_cast_notified_at = GREATEST(last_cast_notified_at, NOW()) WHERE user_fid = $1`,
      [fid],
    );
    return NextResponse.json({ ok: true, enabled: true });
  } catch (err) { return failure(err, 'POST'); }
}

export async function DELETE(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, 'write:profile');
    if (await limited(req, fid)) return NextResponse.json({ error: 'Rate limited' }, { status: 429 });
    const target = parseFid((await req.json().catch(() => null))?.targetFid);
    if (!target) return NextResponse.json({ error: 'targetFid required' }, { status: 400 });
    const db = getDb();
    await ensureCastAlertTable(db);
    await db.query('DELETE FROM push_cast_alerts WHERE user_fid = $1 AND target_fid = $2', [fid, target]);
    return NextResponse.json({ ok: true, enabled: false });
  } catch (err) { return failure(err, 'DELETE'); }
}
