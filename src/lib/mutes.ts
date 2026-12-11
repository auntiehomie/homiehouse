import { getSql } from "@/lib/db";

/**
 * Per-user muted accounts. Keyed by FID so mutes survive username changes;
 * username/display name/pfp are kept only to render the Settings list.
 */

export interface MutedAccount {
  fid: number;
  username: string | null;
  displayName: string | null;
  pfpUrl: string | null;
  mutedAt: string;
}

export const MAX_MUTES = 1000;

const clean = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

/** Validate a client-supplied account. Returns null when the FID is unusable. */
export function parseMutedAccountInput(
  body: any,
): Omit<MutedAccount, "mutedAt"> | null {
  const fid = typeof body?.fid === "string" ? Number(body.fid) : body?.fid;
  if (!Number.isSafeInteger(fid) || fid <= 0) return null;
  const pfp = clean(body?.pfpUrl, 2048);
  return {
    fid,
    username: clean(body?.username, 64)?.replace(/^@/, "") ?? null,
    displayName: clean(body?.displayName, 128),
    pfpUrl: pfp && /^https?:\/\//i.test(pfp) ? pfp : null,
  };
}

function rowToAccount(row: any): MutedAccount {
  return {
    fid: Number(row.muted_fid),
    username: row.username ?? null,
    displayName: row.display_name ?? null,
    pfpUrl: row.pfp_url ?? null,
    mutedAt: new Date(row.muted_at).toISOString(),
  };
}

export async function listMutedAccounts(
  userFid: number,
): Promise<MutedAccount[]> {
  const sql = getSql();
  const rows = await sql`
    SELECT muted_fid, username, display_name, pfp_url, muted_at
    FROM muted_accounts WHERE user_fid = ${userFid}
    ORDER BY muted_at DESC LIMIT ${MAX_MUTES}
  `;
  return rows.map(rowToAccount);
}

export async function muteAccount(
  userFid: number,
  account: Omit<MutedAccount, "mutedAt">,
): Promise<MutedAccount | null> {
  const sql = getSql();
  const [, rows] = await sql.transaction(
    [
      sql`SELECT pg_advisory_xact_lock(81623, ${userFid}::int)`,
      sql`
    INSERT INTO muted_accounts (user_fid, muted_fid, username, display_name, pfp_url)
    SELECT ${userFid}, ${account.fid}, ${account.username}, ${account.displayName}, ${account.pfpUrl}
    WHERE (SELECT COUNT(*) FROM muted_accounts WHERE user_fid = ${userFid}) < ${MAX_MUTES}
       OR EXISTS (SELECT 1 FROM muted_accounts WHERE user_fid = ${userFid} AND muted_fid = ${account.fid})
    ON CONFLICT (user_fid, muted_fid) DO UPDATE SET
      username = COALESCE(EXCLUDED.username, muted_accounts.username),
      display_name = COALESCE(EXCLUDED.display_name, muted_accounts.display_name),
      pfp_url = COALESCE(EXCLUDED.pfp_url, muted_accounts.pfp_url)
    RETURNING muted_fid, username, display_name, pfp_url, muted_at
  `,
    ],
    { isolationLevel: "ReadCommitted" },
  );
  return rows.length ? rowToAccount(rows[0]) : null;
}

export async function unmuteAccount(
  userFid: number,
  mutedFid: number,
): Promise<void> {
  const sql = getSql();
  await sql`DELETE FROM muted_accounts WHERE user_fid = ${userFid} AND muted_fid = ${mutedFid}`;
}

/** Muted accounts for many users at once (push digests). */
export async function mutedAccountsByUser(
  userFids: number[],
): Promise<Map<number, { fid: number; username: string | null }[]>> {
  const result = new Map<number, { fid: number; username: string | null }[]>();
  if (!userFids.length) return result;
  const sql = getSql();
  const rows =
    await sql`SELECT user_fid, muted_fid, username FROM muted_accounts WHERE user_fid = ANY(${userFids}::bigint[])`;
  for (const row of rows) {
    const list = result.get(Number(row.user_fid)) ?? [];
    list.push({ fid: Number(row.muted_fid), username: row.username ?? null });
    result.set(Number(row.user_fid), list);
  }
  return result;
}
