import { sql } from "@/lib/db";

/**
 * Saved casts and their notes live in `saved_casts` and `cast_notes`, which
 * were only ever created by the one-off POST /api/migrate. A database that never
 * ran that route has neither table, so the Notes and KB pages failed with
 * `relation "saved_casts" does not exist`.
 *
 * This creates both tables on first use, the same way the other stores in
 * src/lib create theirs. `user_id` takes the type of `users.id`, because the
 * `users` table can come from either /api/migrate (UUID) or onboarding storage
 * (SERIAL), and a foreign key must match the column it points at.
 */

const USERS_TABLE_SQL = `CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fid BIGINT UNIQUE NOT NULL,
  username TEXT,
  display_name TEXT,
  pfp_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
)`;

const USER_ID_TYPES: Record<string, string> = {
  uuid: "UUID",
  integer: "INTEGER",
  bigint: "BIGINT",
};

/** Maps `users.id`'s information_schema data_type to the column type to use. */
export function userIdColumnType(dataType: string | undefined): string {
  const type = dataType ? USER_ID_TYPES[dataType.toLowerCase()] : undefined;
  if (!type) {
    throw new Error(`Unsupported users.id type: ${dataType ?? "missing"}`);
  }
  return type;
}

export function savedCastTableStatements(userIdType: string): string[] {
  return [
    `CREATE TABLE IF NOT EXISTS saved_casts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id ${userIdType} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cast_hash TEXT NOT NULL,
  cast_author_fid BIGINT,
  cast_author_username TEXT,
  cast_text TEXT,
  cast_timestamp TIMESTAMPTZ,
  embeds JSONB DEFAULT '[]',
  raw_cast JSONB,
  saved_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, cast_hash)
)`,
    `CREATE TABLE IF NOT EXISTS cast_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id ${userIdType} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cast_id UUID NOT NULL REFERENCES saved_casts(id) ON DELETE CASCADE,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
)`,
    "CREATE INDEX IF NOT EXISTS idx_saved_casts_user_id ON saved_casts(user_id)",
    "CREATE INDEX IF NOT EXISTS idx_saved_casts_cast_hash ON saved_casts(cast_hash)",
  ];
}

export async function createSavedCastTables(): Promise<void> {
  await sql.query(USERS_TABLE_SQL);
  const rows = (await sql`
    SELECT data_type
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'id'
  `) as Array<{ data_type: string }>;
  const userIdType = userIdColumnType(rows[0]?.data_type);
  for (const statement of savedCastTableStatements(userIdType)) {
    await sql.query(statement);
  }
}

let once: Promise<void> | null = null;

/** Create the tables at most once per server instance; retries after a failure. */
export function ensureSavedCastTables(): Promise<void> {
  once ??= createSavedCastTables().catch((error) => {
    once = null;
    throw error;
  });
  return once;
}

/** Postgres "undefined_table": the relation does not exist. */
export function isMissingTableError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "42P01"
  );
}

/** Test hook: forget that the tables were checked. */
export function resetSavedCastTablesForTests(): void {
  once = null;
}
