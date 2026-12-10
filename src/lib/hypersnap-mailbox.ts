/**
 * Capability discovery and automatic routing for the Hypersnap encrypted
 * mailbox protocol.
 *
 * Routing: `findMailboxRoute()` probes every known node's public capability
 * endpoint in parallel (no credentials, no FIDs, no message data) and picks
 * the best one — most mailbox capabilities first, then lowest latency. The
 * chosen node is pinned in this browser and reused while it still advertises
 * support, so a conversation is never split across nodes.
 *
 * Mail traffic itself goes only to that one routed node. It must not use the
 * per-request feed fallback, since that could split a conversation across
 * nodes or disclose mailbox metadata to several operators. A node the user
 * sets by hand overrides routing completely.
 */

const HYPERSNAP_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_HYPERSNAP_URL) ||
  'https://haatz.quilibrium.com';
const MAILBOX_NODE_STORAGE_KEY = 'hh_hypersnap_mailbox_node_v1';
const MAILBOX_ROUTE_STORAGE_KEY = 'hh_hypersnap_mailbox_route_v1';
/** Extra public nodes to consider for routing (comma or space separated). */
const EXTRA_MAILBOX_NODES =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_HYPERSNAP_MAILBOX_NODES) || '';
const DEFAULT_NODE = 'https://haatz.quilibrium.com';
const PROBE_TIMEOUT_MS = 5000;

export const HYPERSNAP_MAILBOX_PROTOCOL = 'hypersnap.mailbox.v1';

export type HypersnapMailboxCapability = {
  protocol: typeof HYPERSNAP_MAILBOX_PROTOCOL;
  enabled: boolean;
  capabilities?: {
    encryptedEnvelopes?: boolean;
    inboxCursor?: boolean;
    deviceKeys?: boolean;
    liveUpdates?: boolean;
  };
};

export type MailboxAvailability =
  | { available: true; capability: HypersnapMailboxCapability }
  | { available: false; reason: 'unsupported' | 'unreachable' | 'invalid-response' };

function normalizeNodeUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    const isLocalHttp = url.protocol === 'http:' &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]');
    if (url.protocol !== 'https:' && !isLocalHttp) return null;
    if (url.username || url.password || url.search || url.hash) return null;
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

function readStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(key);
    return saved ? normalizeNodeUrl(saved) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** The node the user set by hand in this browser, if any. */
export function getManualMailboxNodeUrl(): string | null {
  return readStorage(MAILBOX_NODE_STORAGE_KEY);
}

/** Resolve the manual override, then the pinned automatic route, then the app's primary. */
export function getMailboxNodeUrl(): string {
  return getManualMailboxNodeUrl() ?? readStorage(MAILBOX_ROUTE_STORAGE_KEY) ?? HYPERSNAP_BASE.replace(/\/+$/, '');
}

/** Forget the manual node so automatic routing takes over again. */
export function clearManualMailboxNode(): void {
  writeStorage(MAILBOX_NODE_STORAGE_KEY, null);
}

/** Store a mailbox node URL only in this browser. */
export function saveMailboxNodeUrl(value: string): boolean {
  const normalized = normalizeNodeUrl(value);
  if (!normalized) return false;
  return writeStorage(MAILBOX_NODE_STORAGE_KEY, normalized);
}

/**
 * Detect mailbox support on one node (the current route by default).
 * Fail closed: no other node is queried and no legacy DM service is used.
 */
export async function probeHypersnapMailbox(nodeUrl: string = getMailboxNodeUrl()): Promise<MailboxAvailability> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

  try {
    const response = await fetch(`${nodeUrl}/v1/hypersnap/mailbox/capabilities`, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });

    if (response.status === 404 || response.status === 501) {
      return { available: false, reason: 'unsupported' };
    }
    if (!response.ok) return { available: false, reason: 'unreachable' };

    const payload = await response.json() as Partial<HypersnapMailboxCapability>;
    if (payload.protocol !== HYPERSNAP_MAILBOX_PROTOCOL || typeof payload.enabled !== 'boolean') {
      return { available: false, reason: 'invalid-response' };
    }
    if (!payload.enabled) return { available: false, reason: 'unsupported' };

    return { available: true, capability: payload as HypersnapMailboxCapability };
  } catch {
    return { available: false, reason: 'unreachable' };
  } finally {
    clearTimeout(timeout);
  }
}

// ── Automatic routing ───────────────────────────────────────────────────────

export type MailboxNodeProbe = {
  url: string;
  availability: MailboxAvailability;
  latencyMs: number;
};

export type MailboxRoute =
  | { status: 'routed'; url: string; mode: 'auto' | 'manual'; latencyMs: number; capability: HypersnapMailboxCapability; probes: MailboxNodeProbe[] }
  | { status: 'none'; mode: 'auto' | 'manual'; probes: MailboxNodeProbe[] };

/** Every node worth asking: app primary, configured extras, the public default. De-duplicated. */
export function getMailboxCandidateNodes(): string[] {
  const raw = [
    readStorage(MAILBOX_ROUTE_STORAGE_KEY),
    HYPERSNAP_BASE,
    ...EXTRA_MAILBOX_NODES.split(/[\s,]+/),
    DEFAULT_NODE,
  ];
  const seen = new Set<string>();
  const nodes: string[] = [];
  for (const value of raw) {
    const url = value ? normalizeNodeUrl(value) : null;
    if (url && !seen.has(url)) {
      seen.add(url);
      nodes.push(url);
    }
  }
  return nodes;
}

function capabilityScore(capability: HypersnapMailboxCapability): number {
  const c = capability.capabilities ?? {};
  // Device keys and envelopes are required to message at all; the cursor and
  // live updates make delivery reliable and fast.
  return (c.encryptedEnvelopes ? 8 : 0) + (c.deviceKeys ? 4 : 0) + (c.inboxCursor ? 2 : 0) + (c.liveUpdates ? 1 : 0);
}

async function timedProbe(url: string): Promise<MailboxNodeProbe> {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const availability = await probeHypersnapMailbox(url);
  const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return { url, availability, latencyMs: Math.round(ended - started) };
}

/**
 * Pick the best node for encrypted mail.
 *
 * - A manual node is used as-is (one probe, never replaced).
 * - Otherwise the pinned route is kept while it still supports mailboxes, so
 *   an existing conversation stays on one node.
 * - Otherwise every candidate is probed in parallel and the best supporting
 *   node (capabilities, then latency) becomes the new pinned route.
 */
export async function findMailboxRoute(): Promise<MailboxRoute> {
  const manual = getManualMailboxNodeUrl();
  if (manual) return resolveRoute([await timedProbe(manual)], 'manual');

  const pinned = readStorage(MAILBOX_ROUTE_STORAGE_KEY);
  if (pinned) {
    const probe = await timedProbe(pinned);
    if (probe.availability.available) return resolveRoute([probe], 'auto');
  }

  const probes = await Promise.all(getMailboxCandidateNodes().map(timedProbe));
  const route = resolveRoute(probes, 'auto');
  writeStorage(MAILBOX_ROUTE_STORAGE_KEY, route.status === 'routed' ? route.url : null);
  return route;
}

function resolveRoute(probes: MailboxNodeProbe[], mode: 'auto' | 'manual'): MailboxRoute {
  const supporting = probes
    .filter((probe): probe is MailboxNodeProbe & { availability: { available: true; capability: HypersnapMailboxCapability } } => probe.availability.available)
    .sort((a, b) =>
      capabilityScore(b.availability.capability) - capabilityScore(a.availability.capability) ||
      a.latencyMs - b.latencyMs);
  const best = supporting[0];
  if (!best) return { status: 'none', mode, probes };
  return { status: 'routed', url: best.url, mode, latencyMs: best.latencyMs, capability: best.availability.capability, probes };
}
