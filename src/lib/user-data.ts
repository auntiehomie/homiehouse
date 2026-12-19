/**
 * Everything HomieHouse stores about a person, keyed by their FID, so they
 * can download it (GET /api/my-data) or erase it (DELETE /api/my-data).
 *
 * Casts, follows, reactions, and profiles are NOT here: they live on the
 * Hypersnap network, signed with the person's own keys, and work in any
 * client. This file covers only what HomieHouse keeps on its own servers.
 *
 * When you add a table keyed by fid, add it here too. The test in
 * __tests__/lib/user-data.test.ts lists every table and fails if one is
 * missing from both USER_DATA and NOT_PERSONAL.
 */

export type Disposition =
  /** Removed when the person deletes their data. */
  | "delete"
  /** Kept on delete: balances, rewards, or payment records (still exported). */
  | "retain";

export interface UserDataTable {
  table: string;
  /** SQL condition with $1 = fid. */
  where: string;
  label: string;
  disposition: Disposition;
  /** Columns never exported, such as secrets. */
  omit?: string[];
}

const USER_IDS = "(SELECT id FROM users WHERE fid = $1)";

export const USER_DATA: UserDataTable[] = [
  // Account and sign-in
  {
    table: "users",
    where: "fid = $1",
    label: "Account profile copy",
    disposition: "delete",
  },
  {
    table: "onboarding_state",
    where: `user_id IN ${USER_IDS}`,
    label: "Onboarding progress",
    disposition: "delete",
  },
  {
    table: "magic_link_tokens",
    where: `user_id IN ${USER_IDS}`,
    label: "Email sign-in links",
    disposition: "delete",
    omit: ["token"],
  },
  {
    table: "sessions",
    where: "user_fid = $1",
    label: "Sign-in sessions",
    disposition: "delete",
    omit: ["session_id"],
  },
  {
    table: "user_signers",
    where: "user_fid = $1",
    label: "Approved app signer public keys",
    disposition: "delete",
  },
  {
    table: "push_subscriptions",
    where: "user_fid = $1",
    label: "Push notification devices",
    disposition: "delete",
    omit: ["subscription"],
  },
  {
    table: "push_cast_alerts",
    where: "user_fid = $1",
    label: "Cast alerts",
    disposition: "delete",
  },

  // Your content and preferences
  {
    table: "saved_casts",
    where: `user_id IN ${USER_IDS}`,
    label: "Saved casts",
    disposition: "delete",
  },
  {
    table: "cast_notes",
    where: `user_id IN ${USER_IDS}`,
    label: "Notes on saved casts",
    disposition: "delete",
  },
  {
    table: "scheduled_casts",
    where: "user_fid = $1",
    label: "Scheduled casts",
    disposition: "delete",
    omit: ["signer_uuid"],
  },
  {
    table: "saved_mini_apps",
    where: "user_fid = $1",
    label: "Saved mini apps",
    disposition: "delete",
  },
  {
    table: "vault_keys",
    where: "fid = $1",
    label:
      "Encrypted vault keys (locked copies only your passkey or recovery code can open)",
    disposition: "delete",
  },
  {
    table: "vault_items",
    where: "fid = $1",
    label:
      "Encrypted notes and drafts (ciphertext; HomieHouse cannot read them)",
    disposition: "delete",
  },
  {
    table: "linked_wallets",
    where: "fid = $1",
    label: "Wallets you linked to your account (addresses only, no keys)",
    disposition: "delete",
  },
  {
    table: "wallet_link_challenges",
    where: "fid = $1",
    label: "Unused wallet-link requests (expire after 5 minutes)",
    disposition: "delete",
  },
  {
    table: "muted_accounts",
    where: "user_fid = $1",
    label: "Muted accounts",
    disposition: "delete",
  },
  {
    table: "curated_list_follows",
    where: "follower_fid = $1",
    label: "Followed lists",
    disposition: "delete",
  },
  {
    table: "user_curation_preferences",
    where: "fid = $1",
    label: "Feed preferences",
    disposition: "delete",
  },

  // Learning
  {
    table: "learning_progress",
    where: "fid = $1",
    label: "Learning path and progress",
    disposition: "delete",
  },
  {
    table: "course_completions",
    where: "fid = $1",
    label: "Finished courses",
    disposition: "delete",
  },
  {
    table: "learning_streaks",
    where: "fid = $1",
    label: "Learning streak",
    disposition: "delete",
  },

  // What the bot remembers
  {
    table: "agent_user_memory",
    where: "fid = $1",
    label: "What @thehomie remembers about you",
    disposition: "delete",
  },
  {
    table: "agent_context_documents",
    where: `source_type = 'cast' AND metadata->>'fid' = $1::text`,
    label: "Your casts indexed for @thehomie context",
    disposition: "delete",
    omit: ["embedding"],
  },

  // Rewards, balances, and payments (kept so balances and receipts stay correct)
  {
    table: "learning_reward_plans",
    where: "fid = $1",
    label: "HH2 reward plan",
    disposition: "retain",
  },
  {
    table: "learning_reward_attempts",
    where: "fid = $1",
    label: "HH2 quiz attempts",
    disposition: "retain",
    omit: ["quiz_key"],
  },
  {
    table: "hh2_reward_events",
    where: "fid = $1",
    label: "HH2 earned",
    disposition: "retain",
  },
  {
    table: "hh2_claims",
    where: "fid = $1",
    label: "HH2 claims",
    disposition: "retain",
  },
  {
    table: "hh2_daily_challenges",
    where: "fid = $1",
    label: "Daily challenge results",
    disposition: "retain",
  },
  {
    table: "hh2_streak_bonuses",
    where: "fid = $1",
    label: "Streak bonuses",
    disposition: "retain",
  },
  {
    table: "hh2_stakes",
    where: "fid = $1",
    label: "HH2 staked",
    disposition: "retain",
  },
  {
    table: "hh2_active_boosts",
    where: "fid = $1",
    label: "Active boosts",
    disposition: "retain",
  },
  {
    table: "hh2_burns",
    where: "fid = $1",
    label: "HH2 spent",
    disposition: "retain",
  },
  {
    table: "hh2_purchases",
    where: "user_fid = $1",
    label: "Shop purchases",
    disposition: "retain",
  },
  {
    table: "pro_subscribers",
    where: "user_fid = $1",
    label: "Pro subscription",
    disposition: "retain",
  },
  {
    table: "ask_homie_pro_subscribers",
    where: "user_fid = $1",
    label: "Ask Homie Pro subscription",
    disposition: "retain",
  },
  {
    table: "ask_homie_usage",
    where: "user_fid = $1",
    label: "Ask Homie usage limits",
    disposition: "retain",
  },
  {
    table: "pfp_studio_generations",
    where: "fid = $1",
    label: "PFP Studio orders",
    disposition: "retain",
  },
  {
    table: "sponsored_casts",
    where: "sponsor_fid = $1",
    label: "Sponsored casts",
    disposition: "retain",
  },
];

/**
 * Tables with no per-person data, or only the bot's own posts. Listed so the
 * coverage test can tell "reviewed, not personal" from "forgotten".
 */
export const NOT_PERSONAL = [
  "agent_posts",
  "agent_x_posts",
  "agent_x_state",
  "agent_x_usage",
  "bot_replies",
  "kb_articles",
  "lesson_correction_reports",
  "hh2_daily_challenge_draws",
  "agent_memory_optouts",
];

/** The phrase the person types to confirm deletion. */
export const DELETE_CONFIRMATION = "delete my data";

export const OPT_OUT_TABLE_SQL =
  "CREATE TABLE IF NOT EXISTS agent_memory_optouts (fid BIGINT PRIMARY KEY, opted_out_at TIMESTAMPTZ NOT NULL DEFAULT NOW())";

/** Erasing data also opts the person out of bot memory, so it is not rebuilt. */
export const OPT_OUT_ON_DELETE_SQL =
  "INSERT INTO agent_memory_optouts (fid) VALUES ($1) ON CONFLICT (fid) DO NOTHING";

type Query = (
  text: string,
  params: unknown[],
) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;

async function tableExists(query: Query, table: string): Promise<boolean> {
  const { rows } = await query("SELECT to_regclass($1) AS name", [
    `public.${table}`,
  ]);
  return !!rows[0]?.name;
}

export interface ExportedTable {
  label: string;
  keptIfYouDelete: boolean;
  rows: Record<string, unknown>[];
}

export async function exportUserData(
  query: Query,
  fid: number,
): Promise<Record<string, ExportedTable>> {
  const out: Record<string, ExportedTable> = {};
  for (const entry of USER_DATA) {
    if (!(await tableExists(query, entry.table))) continue;
    try {
      const { rows } = await query(
        `SELECT * FROM ${entry.table} WHERE ${entry.where}`,
        [fid],
      );
      if (!rows.length) continue;
      out[entry.table] = {
        label: entry.label,
        keptIfYouDelete: entry.disposition === "retain",
        rows: rows.map((row) =>
          Object.fromEntries(
            Object.entries(row).filter(([key]) => !entry.omit?.includes(key)),
          ),
        ),
      };
    } catch (err) {
      console.warn(
        `[user-data] export skipped ${entry.table}:`,
        (err as Error).message,
      );
    }
  }
  return out;
}

/**
 * Erase every 'delete' table for this fid. Children before parents: rows that
 * reference users(id) go first, `users` last. Each table is attempted even
 * if another fails, and failures are returned so the person can retry.
 */
export async function deleteUserData(
  query: Query,
  fid: number,
): Promise<{ removed: Record<string, number>; failed: string[] }> {
  const removed: Record<string, number> = {};
  const failed: string[] = [];
  const deletable = USER_DATA.filter((entry) => entry.disposition === "delete");
  const ordered = [
    ...deletable.filter((entry) => entry.table !== "users"),
    ...deletable.filter((entry) => entry.table === "users"),
  ];
  for (const entry of ordered) {
    try {
      if (!(await tableExists(query, entry.table))) continue;
      const result = await query(
        `DELETE FROM ${entry.table} WHERE ${entry.where}`,
        [fid],
      );
      removed[entry.table] = result.rowCount ?? 0;
    } catch (err) {
      // Keep going so one schema mismatch does not block the rest; the caller reports it.
      console.error(
        `[user-data] delete failed for ${entry.table}:`,
        (err as Error).message,
      );
      failed.push(entry.table);
    }
  }
  return { removed, failed };
}
