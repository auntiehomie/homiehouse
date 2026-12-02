import { NextRequest, NextResponse } from 'next/server';
import { verifyFarcasterSignerAuth } from '@/lib/auth';
import { AuthError } from '@/lib/errors';
import { rateLimit } from '@/lib/ratelimit';
import { countMutedAccounts, listMutedAccounts, MAX_MUTES, muteAccount, parseMutedAccountInput, unmuteAccount } from '@/lib/mutes';

const noStore = { 'Cache-Control': 'private, no-store' };

function fail(error: unknown, label: string) {
  if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error(`mutes ${label} error:`, error);
  return NextResponse.json({ error: 'Could not update muted accounts' }, { status: 500 });
}

async function limited(fid: number) {
  const { success } = await rateLimit(`mutes:${fid}`, 60, 60);
  return success ? null : NextResponse.json({ error: 'Rate limited' }, { status: 429 });
}

/** GET /api/mutes — the signed-in user's muted accounts, newest first. */
export async function GET(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, 'read:all');
    const blocked = await limited(fid); if (blocked) return blocked;
    return NextResponse.json({ accounts: await listMutedAccounts(fid) }, { headers: noStore });
  } catch (error) { return fail(error, 'GET'); }
}

/** POST /api/mutes { fid, username?, displayName?, pfpUrl? } — mute an account. */
export async function POST(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, 'write:lists');
    const blocked = await limited(fid); if (blocked) return blocked;
    const account = parseMutedAccountInput(await req.json().catch(() => null));
    if (!account) return NextResponse.json({ error: 'A valid account FID is required' }, { status: 400 });
    if (account.fid === fid) return NextResponse.json({ error: "You can't mute yourself" }, { status: 400 });
    if (await countMutedAccounts(fid) >= MAX_MUTES) {
      return NextResponse.json({ error: `You can mute up to ${MAX_MUTES} accounts` }, { status: 409 });
    }
    return NextResponse.json({ account: await muteAccount(fid, account) }, { headers: noStore });
  } catch (error) { return fail(error, 'POST'); }
}

/** DELETE /api/mutes { fid } — unmute an account. */
export async function DELETE(req: NextRequest) {
  try {
    const fid = await verifyFarcasterSignerAuth(req, 'write:lists');
    const blocked = await limited(fid); if (blocked) return blocked;
    const account = parseMutedAccountInput(await req.json().catch(() => null));
    if (!account) return NextResponse.json({ error: 'A valid account FID is required' }, { status: 400 });
    await unmuteAccount(fid, account.fid);
    return NextResponse.json({ unmuted: true }, { headers: noStore });
  } catch (error) { return fail(error, 'DELETE'); }
}
