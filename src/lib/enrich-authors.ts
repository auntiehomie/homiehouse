/**
 * Fill in author names and pictures for accounts the Neynar-style endpoints
 * only know by placeholder (e.g. native Hypersnap accounts: "fid:4294967437").
 *
 * Walks an API response, finds user objects ({ fid, username/display_name })
 * whose display name is a placeholder or whose picture is missing, reads their
 * signed profile data from Hypersnap (/v1/userDataByFid) and patches them in
 * place. Lookups are cached per server instance and time-boxed so a slow node
 * never holds up a feed.
 *
 * Server-only.
 */

import {
  fetchHypersnapUserData,
  type HypersnapUserData,
} from "@/lib/hypersnap-user-data";
import { isPlaceholderName } from "@/lib/placeholder-name";

const FOUND_TTL_MS = 10 * 60_000;
const EMPTY_TTL_MS = 2 * 60_000;
const MAX_LOOKUPS = 20;
const CONCURRENCY = 6;
const BUDGET_MS = 3_000;

const cache = new Map<number, { data: HypersnapUserData; expires: number }>();

/** Test hook. */
export function resetAuthorCache(): void {
  cache.clear();
}

/** Remember fresh user data (e.g. after /api/profile read it directly). */
export function rememberUserData(fid: number, data: HypersnapUserData): void {
  cache.set(fid, {
    data,
    expires:
      Date.now() +
      (data.displayName || data.pfpUrl ? FOUND_TTL_MS : EMPTY_TTL_MS),
  });
}

type UserLike = {
  fid?: unknown;
  username?: unknown;
  display_name?: unknown;
  pfp_url?: unknown;
};

function needsData(user: UserLike, fid: number): boolean {
  return (
    isPlaceholderName(
      typeof user.display_name === "string" ? user.display_name : null,
      fid,
    ) || !user.pfp_url
  );
}

/** Collect user-like objects by FID (any object with a numeric fid and a name field). */
function collectUsers(root: unknown): Map<number, UserLike[]> {
  const byFid = new Map<number, UserLike[]>();
  const seen = new Set<object>();
  const stack: unknown[] = [root];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object" || seen.has(node)) continue;
    seen.add(node);
    if (Array.isArray(node)) {
      for (const item of node) stack.push(item);
      continue;
    }
    const obj = node as Record<string, unknown>;
    const fid = Number(obj.fid);
    if (
      Number.isSafeInteger(fid) &&
      fid > 0 &&
      ("username" in obj || "display_name" in obj)
    ) {
      const list = byFid.get(fid) ?? [];
      list.push(obj as UserLike);
      byFid.set(fid, list);
    }
    for (const value of Object.values(obj))
      if (value && typeof value === "object") stack.push(value);
  }
  return byFid;
}

function apply(users: UserLike[], data: HypersnapUserData, fid: number): void {
  for (const user of users) {
    if (
      data.displayName &&
      isPlaceholderName(
        typeof user.display_name === "string" ? user.display_name : null,
        fid,
      )
    ) {
      user.display_name = data.displayName;
    }
    if (data.pfpUrl && !user.pfp_url) user.pfp_url = data.pfpUrl;
  }
}

async function lookup(fid: number): Promise<HypersnapUserData> {
  const hit = cache.get(fid);
  if (hit && hit.expires > Date.now()) return hit.data;
  const data = await fetchHypersnapUserData(fid);
  rememberUserData(fid, data);
  return data;
}

/** Patch placeholder authors in `payload` in place; returns the same object. */
export async function enrichAuthors<T>(payload: T): Promise<T> {
  try {
    const byFid = collectUsers(payload);
    const pending: number[] = [];
    for (const [fid, users] of byFid) {
      if (!users.some((user) => needsData(user, fid))) continue;
      const hit = cache.get(fid);
      if (hit && hit.expires > Date.now()) apply(users, hit.data, fid);
      else pending.push(fid);
    }
    const queue = pending.slice(0, MAX_LOOKUPS);
    if (!queue.length) return payload;

    const deadline = Date.now() + BUDGET_MS;
    const worker = async () => {
      while (queue.length && Date.now() < deadline) {
        const fid = queue.shift()!;
        const data = await Promise.race([
          lookup(fid),
          new Promise<HypersnapUserData>((resolve) =>
            setTimeout(() => resolve({}), Math.max(0, deadline - Date.now())),
          ),
        ]);
        apply(byFid.get(fid) ?? [], data, fid);
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker),
    );
  } catch {
    // Enrichment is best-effort; never break the response.
  }
  return payload;
}
