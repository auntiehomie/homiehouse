import { sql } from "@/lib/db";

/**
 * Columns that recurring scheduled casts need on `scheduled_casts`.
 *
 * Added on first use, like the app's other self-healing tables. Every
 * statement is additive (`ADD COLUMN IF NOT EXISTS`, all nullable or with a
 * default), so it never rewrites or drops existing rows.
 */
const STATEMENTS = [
  `ALTER TABLE scheduled_casts ADD COLUMN IF NOT EXISTS recurrence JSONB`,
  `ALTER TABLE scheduled_casts ADD COLUMN IF NOT EXISTS recurrence_end_at TIMESTAMPTZ`,
  `ALTER TABLE scheduled_casts ADD COLUMN IF NOT EXISTS recurrence_max_count INTEGER`,
  `ALTER TABLE scheduled_casts ADD COLUMN IF NOT EXISTS occurrence_count INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE scheduled_casts ADD COLUMN IF NOT EXISTS failure_count INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE scheduled_casts ADD COLUMN IF NOT EXISTS last_published_at TIMESTAMPTZ`,
  `ALTER TABLE scheduled_casts ADD COLUMN IF NOT EXISTS last_cast_hash TEXT`,
  `ALTER TABLE scheduled_casts ADD COLUMN IF NOT EXISTS signer_expires_at TIMESTAMPTZ`,
  `ALTER TABLE scheduled_casts ADD COLUMN IF NOT EXISTS pause_reason TEXT`,
];

let ready: Promise<void> | null = null;

export function ensureScheduledCastColumns(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      for (const statement of STATEMENTS) await sql.query(statement);
    })().catch((error) => {
      ready = null; // try again on the next request
      throw error;
    });
  }
  return ready;
}
