import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { verifyFarcasterSignerAuth } from '@/lib/auth';
import { AuthError } from '@/lib/errors';
import { rateLimit } from '@/lib/ratelimit';
import {
  DELETE_CONFIRMATION,
  OPT_OUT_ON_DELETE_SQL,
  OPT_OUT_TABLE_SQL,
  USER_DATA,
  deleteUserData,
  exportUserData,
} from '@/lib/user-data';

export const maxDuration = 60;

function authFailure(error: unknown) {
  if (error instanceof AuthError) {
    return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
  }
  return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
}

const query = (text: string, params: unknown[]) => getDb().query(text, params);

/** GET /api/my-data: download everything HomieHouse stores about you, as JSON. */
export async function GET(req: NextRequest) {
  let fid: number;
  try {
    fid = await verifyFarcasterSignerAuth(req);
  } catch (error) {
    return authFailure(error);
  }
  const limited = await rateLimit(`my-data-export:${fid}`, 5, 3600);
  if (!limited.success) {
    return NextResponse.json({ ok: false, error: 'Too many exports. Try again in an hour.' }, { status: 429 });
  }
  try {
    const data = await exportUserData(query, fid);
    const body = {
      fid,
      exportedAt: new Date().toISOString(),
      about: 'Everything HomieHouse stores on its servers about this account. Your casts, follows, reactions, and profile live on the Hypersnap network under your own keys and are not included because HomieHouse does not own them. Secrets such as session tokens and signer keys are left out.',
      tables: data,
    };
    return new NextResponse(JSON.stringify(body, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="homiehouse-data-${fid}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[my-data] export failed:', err);
    return NextResponse.json({ ok: false, error: 'Export failed' }, { status: 500 });
  }
}

/**
 * DELETE /api/my-data  { confirm: "delete my data" }
 * Erases your HomieHouse data, signs you out everywhere, and stops @thehomie
 * from remembering you. Reward balances and payment records are kept.
 */
export async function DELETE(req: NextRequest) {
  let fid: number;
  try {
    fid = await verifyFarcasterSignerAuth(req);
  } catch (error) {
    return authFailure(error);
  }
  let body: { confirm?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    /* handled below */
  }
  if (typeof body.confirm !== 'string' || body.confirm.trim().toLowerCase() !== DELETE_CONFIRMATION) {
    return NextResponse.json(
      { ok: false, error: `Type "${DELETE_CONFIRMATION}" to confirm.` },
      { status: 400 },
    );
  }
  try {
    const { removed, failed } = await deleteUserData(query, fid);
    await query(OPT_OUT_TABLE_SQL, []);
    await query(OPT_OUT_ON_DELETE_SQL, [fid]);
    return NextResponse.json({
      ok: failed.length === 0,
      removed,
      failed,
      kept: USER_DATA.filter(entry => entry.disposition === 'retain').map(entry => entry.label),
    }, { status: failed.length ? 207 : 200 });
  } catch (err) {
    console.error('[my-data] delete failed:', err);
    return NextResponse.json({ ok: false, error: 'Delete failed' }, { status: 500 });
  }
}
