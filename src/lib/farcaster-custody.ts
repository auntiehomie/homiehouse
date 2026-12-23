import type { Address } from "viem";
import { getNativeAccountByCustody, getNativeCustodyOf, isNativeFid, parseFid } from "@/lib/hypersnap-native";
import { fetchFromHypersnapNodes } from "@/lib/hypersnap-nodes";

/**
 * FID custody as Hypersnap sees it.
 *
 * Hypersnap stopped reading the Farcaster IdRegistry on Optimism at the
 * Nov 2026 validator fork, so legacy FID ownership on Hypersnap is frozen at
 * the IdRegistry events it ingested before then. A custody transfer made on
 * Optimism after the fork does not change who Hypersnap accepts as custody
 * (for example when validating a KEY_ADD). Reading Optimism directly would
 * then disagree with Hypersnap, so legacy custody is read from the
 * IdRegistry events that a Hypersnap node holds instead.
 *
 * Native FIDs (>= 2^32) come from Hypersnap's native registry.
 */

const ID_REGISTER_EVENT = "EVENT_TYPE_ID_REGISTER";
/** IdRegistry event types that set custody. CHANGE_RECOVERY does not. */
const CUSTODY_EVENT_TYPES = new Set([
  "ID_REGISTER_EVENT_TYPE_REGISTER",
  "ID_REGISTER_EVENT_TYPE_TRANSFER",
]);
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const MAX_PAGES = 5;

interface IdRegisterEvent {
  fid?: unknown;
  blockNumber?: unknown;
  logIndex?: unknown;
  idRegisterEventBody?: { to?: unknown; eventType?: unknown };
}

function isNotFound(status: number, text: string): boolean {
  return status === 404 || /not.?found|no such|unknown fid/i.test(text);
}

function order(event: IdRegisterEvent): [number, number] {
  return [Number(event.blockNumber ?? 0), Number(event.logIndex ?? 0)];
}

/**
 * Custody of a legacy FID from the IdRegistry events Hypersnap ingested:
 * the `to` address of the latest REGISTER or TRANSFER event. Null when the
 * node knows no such FID. Throws when no node can answer.
 */
async function legacyCustodyOf(fid: number): Promise<Address | null> {
  const events: IdRegisterEvent[] = [];
  let pageToken = "";
  for (let page = 0; page < MAX_PAGES; page++) {
    const query = new URLSearchParams({ fid: String(fid), event_type: ID_REGISTER_EVENT });
    if (pageToken) query.set("pageToken", pageToken);
    const { response } = await fetchFromHypersnapNodes(`/v1/onChainEventsByFid?${query}`, {
      timeoutMs: 8_000,
      label: "hypersnap/custody",
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      if (isNotFound(response.status, text)) return null;
      throw new Error(`Hypersnap custody lookup failed (${response.status}).`);
    }
    const data = await response.json();
    if (Array.isArray(data?.events)) events.push(...data.events);
    pageToken = typeof data?.nextPageToken === "string" ? data.nextPageToken : "";
    if (!pageToken) break;
  }

  let latest: IdRegisterEvent | null = null;
  for (const event of events) {
    const body = event?.idRegisterEventBody;
    if (!body || !CUSTODY_EVENT_TYPES.has(String(body.eventType))) continue;
    if (!ADDRESS.test(String(body.to ?? ""))) continue;
    if (parseFid(event.fid) !== null && parseFid(event.fid) !== fid) continue;
    if (!latest) {
      latest = event;
      continue;
    }
    const [block, log] = order(event);
    const [latestBlock, latestLog] = order(latest);
    if (block > latestBlock || (block === latestBlock && log > latestLog)) latest = event;
  }
  const to = latest?.idRegisterEventBody?.to;
  return typeof to === "string" ? (to.toLowerCase() as Address) : null;
}

/**
 * Legacy FID whose custody wallet is `address` on Hypersnap. The by-address
 * index can still point at a FID the wallet later transferred away, so the
 * FID's current custody is checked before it is returned.
 */
async function legacyCustodyFidOf(address: Address): Promise<number | null> {
  const query = new URLSearchParams({ address: address.toLowerCase() });
  const { response } = await fetchFromHypersnapNodes(
    `/v1/onChainIdRegistryEventByAddress?${query}`,
    { timeoutMs: 8_000, label: "hypersnap/custody" },
  );
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    if (isNotFound(response.status, text)) return null;
    throw new Error(`Hypersnap custody lookup failed (${response.status}).`);
  }
  const fid = parseFid((await response.json())?.fid);
  if (!fid || isNativeFid(fid)) return null;
  const custody = await legacyCustodyOf(fid);
  return custody && custody === address.toLowerCase() ? fid : null;
}

/**
 * FID whose custody wallet is `address`, per Hypersnap: a legacy FID from
 * the IdRegistry events it ingested before the fork, or a native FID from its
 * native registry. A legacy FID wins when a wallet has both. Returns null when
 * the wallet owns no FID; throws only when neither lookup could be answered.
 */
export async function custodyFidOf(address: Address): Promise<number | null> {
  const [legacy, native] = await Promise.allSettled([
    legacyCustodyFidOf(address),
    getNativeAccountByCustody(address),
  ]);
  if (legacy.status === "fulfilled" && legacy.value) return legacy.value;
  if (native.status === "fulfilled" && native.value) return native.value.fid;
  if (legacy.status === "rejected" && native.status === "rejected") throw legacy.reason;
  return null;
}

/**
 * Custody address of `fid` as Hypersnap sees it: its native registry for
 * native FIDs (>= 2^32), otherwise the IdRegistry events it ingested before
 * the fork. Null when unknown.
 */
export async function custodyAddressOf(fid: number): Promise<Address | null> {
  if (isNativeFid(fid)) return getNativeCustodyOf(fid);
  return legacyCustodyOf(fid);
}
