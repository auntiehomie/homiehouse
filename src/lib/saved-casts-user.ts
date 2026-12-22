import { sql } from "@/lib/db";

/**
 * Saved casts hang off a row in `users`, but that table has two possible shapes
 * in production, depending on which code created it first:
 *
 * - /api/migrate and the saved casts schema: `id UUID`, `fid BIGINT UNIQUE NOT NULL`.
 * - Email onboarding (src/lib/onboarding-storage.ts): `id SERIAL`,
 *   `email TEXT UNIQUE NOT NULL`, and `fid` added later with no unique constraint.
 *
 * `INSERT INTO users (fid) ... ON CONFLICT (fid)` fails on the second shape twice
 * over: Postgres refuses an ON CONFLICT target with no matching unique constraint,
 * and the row has no email. This finds the user's row by FID first and, only when
 * there is none, inserts one that fits whichever shape the table has, without
 * changing the table.
 */

let emailRequired: Promise<boolean> | null = null;

/** True when `users.email` must be filled in (NOT NULL with no default). */
export function usersRequireEmail(): Promise<boolean> {
  emailRequired ??= (async () => {
    const rows = (await sql`
      SELECT is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'email'
    `) as Array<{ is_nullable: string; column_default: string | null }>;
    const column = rows[0];
    return Boolean(column && column.is_nullable === "NO" && column.column_default == null);
  })().catch((error) => {
    emailRequired = null;
    throw error;
  });
  return emailRequired;
}

/**
 * A stand-in address for a Farcaster-only user in a table that requires an email.
 * `.invalid` is reserved (RFC 2606), so nothing can ever be delivered to it, and it
 * can never match an address someone types into the email sign-in.
 */
export function farcasterPlaceholderEmail(fid: number): string {
  return `fid-${fid}@farcaster.homiehouse.invalid`;
}

async function findUserId(fid: number): Promise<string | number | null> {
  const [row] = (await sql`
    SELECT id FROM users WHERE fid = ${fid} ORDER BY created_at ASC NULLS LAST LIMIT 1
  `) as Array<{ id: string | number }>;
  return row?.id ?? null;
}

/** The `users.id` for this FID, creating the row if the user has none yet. */
export async function findOrCreateUserIdForFid(
  fid: number,
  username?: string | null,
): Promise<string | number | null> {
  const existing = await findUserId(fid);
  if (existing != null) return existing;

  if (await usersRequireEmail()) {
    await sql`
      INSERT INTO users (fid, username, email)
      VALUES (${fid}, ${username ?? null}, ${farcasterPlaceholderEmail(fid)})
      ON CONFLICT DO NOTHING
    `;
  } else {
    await sql`
      INSERT INTO users (fid, username)
      VALUES (${fid}, ${username ?? null})
      ON CONFLICT DO NOTHING
    `;
  }
  return findUserId(fid);
}

/** Test hook: forget the cached users table shape. */
export function resetSavedCastsUserForTests(): void {
  emailRequired = null;
}
