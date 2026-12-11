/**
 * Read an account's profile fields (USER_DATA_ADD messages) straight from
 * Hypersnap's protocol API: GET /v1/userDataByFid?fid=N.
 *
 * The Neynar-style /v2/farcaster/user/bulk endpoint returns only a
 * placeholder ("fid:4294967437") for native Hypersnap accounts, so names and
 * pictures published with a Homiehouse signer never appeared. This reads the
 * signed messages themselves and keeps the newest value per field.
 *
 * Server-only: it goes through fetchFromHypersnapNodes (private node URLs).
 */

import { fetchFromHypersnapNodes } from "@/lib/hypersnap-nodes";

export interface HypersnapUserData {
  displayName?: string;
  pfpUrl?: string;
  bio?: string;
  url?: string;
}

const FIELD_BY_TYPE: Record<string, keyof HypersnapUserData> = {
  USER_DATA_TYPE_PFP: "pfpUrl",
  "1": "pfpUrl",
  USER_DATA_TYPE_DISPLAY: "displayName",
  "2": "displayName",
  USER_DATA_TYPE_BIO: "bio",
  "3": "bio",
  USER_DATA_TYPE_URL: "url",
  "5": "url",
};

interface RawMessage {
  data?: {
    type?: string | number;
    fid?: number | string;
    timestamp?: number | string;
    userDataBody?: { type?: string | number; value?: unknown };
  };
}

/** Newest value per field from a /v1/userDataByFid response (list or single message). */
export function parseUserDataResponse(
  body: unknown,
  fid: number,
): HypersnapUserData {
  const record = body as { messages?: RawMessage[] } & RawMessage;
  const messages: RawMessage[] = Array.isArray(record?.messages)
    ? record.messages
    : record?.data
      ? [record]
      : [];
  const newest = new Map<
    keyof HypersnapUserData,
    { value: string; timestamp: number }
  >();
  for (const message of messages) {
    const data = message?.data;
    if (!data || Number(data.fid) !== fid) continue;
    if (
      data.type != null &&
      !["MESSAGE_TYPE_USER_DATA_ADD", "11", 11].includes(
        data.type as string | number,
      )
    )
      continue;
    const field = FIELD_BY_TYPE[String(data.userDataBody?.type)];
    const value = data.userDataBody?.value;
    if (!field || typeof value !== "string") continue;
    const timestamp = Number(data.timestamp) || 0;
    const previous = newest.get(field);
    if (!previous || timestamp >= previous.timestamp)
      newest.set(field, { value: value.trim(), timestamp });
  }
  const result: HypersnapUserData = {};
  for (const [field, { value }] of newest) if (value) result[field] = value;
  return result;
}

export async function fetchHypersnapUserData(
  fid: number,
): Promise<HypersnapUserData> {
  if (!Number.isSafeInteger(fid) || fid <= 0) return {};
  try {
    const { response } = await fetchFromHypersnapNodes(
      `/v1/userDataByFid?fid=${fid}`,
      {
        timeoutMs: 5_000,
        totalTimeoutMs: 10_000,
        label: "user-data",
        // A profile update published seconds ago may not be on every node yet.
        tryNextOn404: true,
      },
    );
    if (!response.ok) return {};
    return parseUserDataResponse(await response.json(), fid);
  } catch {
    return {};
  }
}
