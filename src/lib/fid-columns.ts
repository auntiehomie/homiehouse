import { sql } from "@/lib/db";

/**
 * Native Hypersnap FIDs start above 2^32 (e.g. 4294967437), but older tables
 * were created with `fid INTEGER` (max 2,147,483,647). Any query that binds a
 * native FID against such a column fails with "out of range for type integer",
 * which surfaced as "Hypersnap is slow to respond" when creating a session.
 *
 * This widens every FID column in the public schema to BIGINT: columns named
 * `fid` or ending in `_fid`, plus integer arrays named `fids` / `*_fids`.
 * It is idempotent (only integer columns are selected) and runs at most once
 * per server instance.
 */

export interface FidColumn {
  table: string;
  column: string;
  array: boolean;
}

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;

export function widenFidColumnStatement(col: FidColumn): string {
  return `ALTER TABLE ${quoteIdent(col.table)} ALTER COLUMN ${quoteIdent(col.column)} TYPE ${col.array ? "BIGINT[]" : "BIGINT"}`;
}

export async function findNarrowFidColumns(): Promise<FidColumn[]> {
  const rows = (await sql`
    SELECT table_name, column_name, udt_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND (
        (udt_name IN ('int4', 'int2') AND (column_name = 'fid' OR column_name LIKE '%\\_fid'))
        OR (udt_name IN ('_int4', '_int2') AND (column_name = 'fids' OR column_name LIKE '%\\_fids'))
      )
    ORDER BY table_name, column_name
  `) as Array<{ table_name: string; column_name: string; udt_name: string }>;
  return rows.map((row) => ({
    table: row.table_name,
    column: row.column_name,
    array: row.udt_name.startsWith("_"),
  }));
}

export interface WidenResult {
  widened: string[];
  failed: Array<{ column: string; error: string }>;
}

export async function widenFidColumns(): Promise<WidenResult> {
  const result: WidenResult = { widened: [], failed: [] };
  for (const col of await findNarrowFidColumns()) {
    const name = `${col.table}.${col.column}`;
    try {
      await sql.query(widenFidColumnStatement(col));
      result.widened.push(name);
    } catch (error) {
      result.failed.push({
        column: name,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  if (result.widened.length)
    console.info("[fid-columns] widened to BIGINT:", result.widened.join(", "));
  if (result.failed.length)
    console.warn("[fid-columns] could not widen:", result.failed);
  return result;
}

let once: Promise<WidenResult> | null = null;

/** Run the widening once per server instance; never throws. */
export function ensureWideFidColumns(): Promise<WidenResult> {
  once ??= widenFidColumns().catch((error) => {
    once = null; // allow a retry on the next request
    console.warn(
      "[fid-columns] check failed:",
      error instanceof Error ? error.message : error,
    );
    return { widened: [], failed: [] };
  });
  return once;
}
