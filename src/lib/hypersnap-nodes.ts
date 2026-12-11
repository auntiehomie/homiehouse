/**
 * Server-side Hypersnap node selection with failover.
 *
 * Every server route that talks to a Hypersnap node directly uses the same
 * order the cast-submission path already uses:
 *
 *   1. The operator's personal node — MY_HYPERSNAP_NODE_URL (legacy aliases
 *      HYPERSNAP_NODE_URL, SNAPCHAIN_NODE_URL). It serves signer lookups
 *      (/v1/signer, /v1/signersByFid) and accepts KEY_ADD signer
 *      registrations through /v1/submitMessage, not just casts.
 *   2. NEXT_PUBLIC_HYPERSNAP_URL, when it names a different node.
 *   3. HYPERSNAP_FALLBACK_URL (legacy SNAPCHAIN_FALLBACK_URL), defaulting to
 *      haatz.quilibrium.com.
 *   4. HYPERSNAP_FALLBACK_URLS: optional comma-separated extra nodes (e.g. other
 *      validators' public HTTP APIs, with their operators' permission).
 *
 * Within that order, nodes are ranked by how they have actually been doing on
 * this server instance: healthy nodes first, then healthy nodes that have been
 * answering slowly (moving average above SLOW_NODE_MS), then nodes that failed
 * in the last minute. A whole request has an overall time budget, so dead
 * nodes can't stack up timeouts.
 *
 * A node is skipped when it times out, cannot be reached, answers 5xx/429,
 * or reports itself busy. A 404 from the personal node also moves on, because
 * its reverse proxy (rpc.homiehouse.xyz) may not route every path. Any other
 * answer is returned as the authoritative result, so a real rejection from
 * a healthy node is never retried elsewhere.
 *
 * Never import this from browser code: it reads private node URLs and the
 * personal node's write key.
 */

export const DEFAULT_HYPERSNAP_URL = "https://haatz.quilibrium.com";

const WRITE_KEY_HEADER = "x-homiehouse-key";
const BUSY_RESPONSE =
  /\bunavailable\b|mempool|x-err-code"?\s*:\s*"?unavailable/i;

export interface HypersnapNode {
  url: string;
  /** True for the operator's own node (receives the HYPERSNAP_WRITE_KEY header). */
  personal: boolean;
}

function cleanUrl(value: string | undefined | null): string | null {
  const url = value
    ?.trim()
    .replace(/^['"]|['"]$/g, "")
    .replace(/\/+$/, "");
  return url || null;
}

/** Extra fallback nodes from HYPERSNAP_FALLBACK_URLS (comma or whitespace separated). */
export function getExtraFallbackUrls(): string[] {
  return (process.env.HYPERSNAP_FALLBACK_URLS ?? "")
    .split(/[\s,]+/)
    .map(cleanUrl)
    .filter((url): url is string => !!url && /^https?:\/\//.test(url));
}

// ── Node health ─────────────────────────────────────────────────────────────
// Per server instance: a node that just failed goes to the back of the line.
const UNHEALTHY_FOR_MS = 60_000;
/** A node whose recent answers average slower than this is tried after faster healthy nodes. */
export const SLOW_NODE_MS = 2_500;
/** Weight of the newest sample in the latency moving average. */
const LATENCY_WEIGHT = 0.3;
const unhealthyUntil = new Map<string, number>();
const latencyMs = new Map<string, number>();

export function markNodeUnhealthy(url: string): void {
  unhealthyUntil.set(url, Date.now() + UNHEALTHY_FOR_MS);
}

/** Test hook: forget all recorded node failures and timings. */
export function resetNodeHealth(): void {
  unhealthyUntil.clear();
  latencyMs.clear();
}

/** Record a good answer, optionally with how long it took. */
export function markNodeHealthy(url: string, elapsedMs?: number): void {
  unhealthyUntil.delete(url);
  if (elapsedMs != null && Number.isFinite(elapsedMs) && elapsedMs >= 0) {
    const previous = latencyMs.get(url);
    latencyMs.set(
      url,
      previous == null
        ? elapsedMs
        : previous + LATENCY_WEIGHT * (elapsedMs - previous),
    );
  }
}

/** Moving-average response time for a node, if it has answered on this instance. */
export function nodeLatencyMs(url: string): number | undefined {
  return latencyMs.get(url);
}

/**
 * Stable reorder: healthy nodes first, then healthy nodes that have been slow,
 * then nodes that failed recently. Configured order is kept within each group,
 * so the personal node still leads while it is answering well.
 */
export function preferHealthy<T>(items: T[], urlOf: (item: T) => string): T[] {
  const now = Date.now();
  const rank = (item: T) => {
    const url = urlOf(item);
    if ((unhealthyUntil.get(url) ?? 0) > now) return 2;
    return (latencyMs.get(url) ?? 0) > SLOW_NODE_MS ? 1 : 0;
  };
  return items
    .map((item, index) => ({ item, index, rank: rank(item) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ item }) => item);
}

/** Ordered, de-duplicated list of nodes to try: personal → configured public → fallbacks. */
export function getHypersnapNodes(): HypersnapNode[] {
  const personal =
    cleanUrl(process.env.MY_HYPERSNAP_NODE_URL) ||
    cleanUrl(process.env.HYPERSNAP_NODE_URL) ||
    cleanUrl(process.env.SNAPCHAIN_NODE_URL);
  const configured = cleanUrl(process.env.NEXT_PUBLIC_HYPERSNAP_URL);
  const fallback =
    cleanUrl(process.env.HYPERSNAP_FALLBACK_URL) ||
    cleanUrl(process.env.SNAPCHAIN_FALLBACK_URL) ||
    DEFAULT_HYPERSNAP_URL;

  const urls = [
    ...new Set(
      [personal, configured, fallback, ...getExtraFallbackUrls()].filter(
        (u): u is string => !!u,
      ),
    ),
  ];
  return urls.map((url) => ({
    url,
    personal: !!personal && url === personal && url !== DEFAULT_HYPERSNAP_URL,
  }));
}

async function shouldTryNextNode(
  response: Response,
  node: HypersnapNode,
  tryNextOn404: boolean,
): Promise<boolean> {
  if (response.status >= 500 || response.status === 429) return true;
  if (response.status === 404 && (node.personal || tryNextOn404)) return true;
  if (response.ok) return false;
  try {
    return BUSY_RESPONSE.test(await response.clone().text());
  } catch {
    return false;
  }
}

export interface HypersnapNodeFetchOptions extends Omit<RequestInit, "signal"> {
  /** Per-node timeout in ms. Default 8 000. */
  timeoutMs?: number;
  /** Overall budget across all nodes in ms. Default 25 000. */
  totalTimeoutMs?: number;
  /** Restrict to specific nodes, e.g. to keep paginating on the node that issued a page token. */
  nodes?: HypersnapNode[];
  /** Log prefix for failover warnings. */
  label?: string;
  /**
   * Treat 404 from any node as "ask the next one". Use for lookups of data
   * that may not have reached every node yet, such as a signer added seconds ago.
   */
  tryNextOn404?: boolean;
}

export interface HypersnapNodeResult {
  response: Response;
  node: HypersnapNode;
}

/**
 * Fetch `path` (e.g. "/v1/signer?fid=1&signer=ab…") from the first healthy
 * node. Throws only when every node failed at the network level; otherwise
 * returns the last node's response so callers can surface its status.
 */
export async function fetchFromHypersnapNodes(
  path: string,
  options: HypersnapNodeFetchOptions = {},
): Promise<HypersnapNodeResult> {
  const {
    timeoutMs = 8_000,
    totalTimeoutMs = 25_000,
    nodes = getHypersnapNodes(),
    label = "hypersnap",
    tryNextOn404 = false,
    headers,
    ...init
  } = options;
  const writeKey = process.env.HYPERSNAP_WRITE_KEY?.trim();
  const deadline = Date.now() + totalTimeoutMs;
  const ordered = preferHealthy(nodes, (node) => node.url);
  let lastError: unknown;

  for (const [index, node] of ordered.entries()) {
    const remaining = deadline - Date.now();
    if (remaining < 1_000) break;
    const isLast = index === ordered.length - 1;
    const requestHeaders = new Headers(headers);
    if (!requestHeaders.has("accept"))
      requestHeaders.set("accept", "application/json");
    if (node.personal && writeKey)
      requestHeaders.set(WRITE_KEY_HEADER, writeKey);

    const started = Date.now();
    try {
      const response = await fetch(`${node.url}${path}`, {
        cache: "no-store",
        ...init,
        headers: requestHeaders,
        signal: AbortSignal.timeout(Math.min(timeoutMs, remaining)),
      });
      if (isLast || !(await shouldTryNextNode(response, node, tryNextOn404))) {
        if (response.status < 500 && response.status !== 429)
          markNodeHealthy(node.url, Date.now() - started);
        return { response, node };
      }
      markNodeUnhealthy(node.url);
      const reason = await response
        .clone()
        .text()
        .catch(() => "");
      console.warn(
        `[${label}] ${node.personal ? "personal" : "public"} Hypersnap node answered ${response.status}; trying next node. Node said: ${reason.slice(0, 300)}`,
      );
    } catch (error) {
      lastError = error;
      markNodeUnhealthy(node.url);
      if (isLast) break;
      console.warn(
        `[${label}] ${node.personal ? "personal" : "public"} Hypersnap node unavailable; trying next node:`,
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  throw new HypersnapUnavailableError(lastError);
}

/** Every node timed out or was unreachable. */
export class HypersnapUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("Hypersnap nodes did not respond in time. Try again in a moment.");
    this.name = "HypersnapUnavailableError";
    if (cause !== undefined) (this as { cause?: unknown }).cause = cause;
  }
}
