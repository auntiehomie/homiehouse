import { getSql } from '@/lib/db';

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

let tableReady: Promise<void> | null = null;

export function ensureMutesTable(): Promise<void> {
  if (!tableReady) {
    const sql = getSql();
    tableReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS muted_accounts (
          user_fid      INTEGER     NOT NULL,
          muted_fid     INTEGER     NOT NULL,
          username      TEXT,
          display_name  TEXT,
          pfp_url       TEXT,
          muted_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (user_fid, muted_fid)
        )
      `;
    })().catch(error => { tableReady = null; throw error; });
  }
  return tableReady;
}

const clean = (value: unknown, max: number): string | null =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;

/** Validate a client-supplied account. Returns null when the FID is unusable. */
export function parseMutedAccountInput(body: any): Omit<MutedAccount, 'mutedAt'> | null {
  const fid = typeof body?.fid === 'string' ? Number(body.fid) : body?.fid;
  if (!Number.isSafeInteger(fid) || fid <= 0) return null;
  const pfp = clean(body?.pfpUrl, 2048);
  return {
    fid,
    username: clean(body?.username, 64)?.replace(/^@/, '') ?? null,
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

export async function listMutedAccounts(userFid: number): Promise<MutedAccount[]> {
  await ensureMutesTable();
  const sql = getSql();
  const rows = await sql`
    SELECT muted_fid, username, display_name, pfp_url, muted_at
    FROM muted_accounts WHERE user_fid = ${userFid}
    ORDER BY muted_at DESC LIMIT ${MAX_MUTES}
  `;
  return rows.map(rowToAccount);
}

export async function muteAccount(userFid: number, account: Omit<MutedAccount, 'mutedAt'>): Promise<MutedAccount> {
  await ensureMutesTable();
  const sql = getSql();
  const [row] = await sql`
    INSERT INTO muted_accounts (user_fid, muted_fid, username, display_name, pfp_url)
    VALUES (${userFid}, ${account.fid}, ${account.username}, ${account.displayName}, ${account.pfpUrl})
    ON CONFLICT (user_fid, muted_fid) DO UPDATE SET
      username = COALESCE(EXCLUDED.username, muted_accounts.username),
      display_name = COALESCE(EXCLUDED.display_name, muted_accounts.display_name),
      pfp_url = COALESCE(EXCLUDED.pfp_url, muted_accounts.pfp_url)
    RETURNING muted_fid, username, display_name, pfp_url, muted_at
  `;
  return rowToAccount(row);
}

export async function unmuteAccount(userFid: number, mutedFid: number): Promise<void> {
  await ensureMutesTable();
  const sql = getSql();
  await sql`DELETE FROM muted_accounts WHERE user_fid = ${userFid} AND muted_fid = ${mutedFid}`;
}

export async function countMutedAccounts(userFid: number): Promise<number> {
  await ensureMutesTable();
  const sql = getSql();
  const [row] = await sql`SELECT COUNT(*)::int AS n FROM muted_accounts WHERE user_fid = ${userFid}`;
  return Number(row?.n ?? 0);
}

/** Muted accounts for many users at once (push digests). Never throws. */
export async function mutedAccountsByUser(userFids: number[]): Promise<Map<number, { fid: number; username: string | null }[]>> {
  const result = new Map<number, { fid: number; username: string | null }[]>();
  if (!userFids.length) return result;
  try {
    await ensureMutesTable();
    const sql = getSql();
    const rows = await sql`SELECT user_fid, muted_fid, username FROM muted_accounts WHERE user_fid = ANY(${userFids}::int[])`;
    for (const row of rows) {
      const list = result.get(Number(row.user_fid)) ?? [];
      list.push({ fid: Number(row.muted_fid), username: row.username ?? null });
      result.set(Number(row.user_fid), list);
    }
  } catch (error) {
    console.warn('[mutes] could not load muted accounts for push:', error instanceof Error ? error.message : error);
  }
  return result;
}
