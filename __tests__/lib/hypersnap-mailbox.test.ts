import { getMailboxNodeUrl, saveMailboxNodeUrl, probeHypersnapMailbox, HYPERSNAP_MAILBOX_PROTOCOL, findMailboxRoute, clearManualMailboxNode, getMailboxCandidateNodes } from '@/lib/hypersnap-mailbox';

const originalFetch = globalThis.fetch;
const values = new Map<string, string>();

beforeEach(() => {
  values.clear();
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  } } });
  globalThis.fetch = jest.fn();
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  Reflect.deleteProperty(globalThis, 'window');
});

test('stores a normalized browser-selected node and probes only that node', async () => {
  expect(saveMailboxNodeUrl('https://mail.example/custom/')).toBe(true);
  expect(getMailboxNodeUrl()).toBe('https://mail.example/custom');
  jest.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ protocol: HYPERSNAP_MAILBOX_PROTOCOL, enabled: true })));
  await expect(probeHypersnapMailbox()).resolves.toMatchObject({ available: true });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith('https://mail.example/custom/v1/hypersnap/mailbox/capabilities', expect.objectContaining({ credentials: 'omit', method: 'GET' }));
});
test.each(['http://remote.example', 'https://user:pass@mail.example', 'https://mail.example?q=1', 'https://mail.example#fragment', 'javascript:alert(1)', ''])('rejects unsafe node URL %s', value => {
  expect(saveMailboxNodeUrl(value)).toBe(false);
  expect(values.size).toBe(0);
});
test('permits local HTTP nodes for development', () => {
  expect(saveMailboxNodeUrl('http://localhost:3001/')).toBe(true);
  expect(getMailboxNodeUrl()).toBe('http://localhost:3001');
});
test.each([404, 501])('does not fall back when mailbox support returns %s', async status => {
  jest.mocked(fetch).mockResolvedValue(new Response('', { status }));
  await expect(probeHypersnapMailbox()).resolves.toEqual({ available: false, reason: 'unsupported' });
  expect(fetch).toHaveBeenCalledTimes(1);
});
test('rejects an unrelated protocol', async () => {
  jest.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ protocol: 'other', enabled: true })));
  await expect(probeHypersnapMailbox()).resolves.toEqual({ available: false, reason: 'invalid-response' });
});
test('fails closed on a network error without changing nodes', async () => {
  jest.mocked(fetch).mockRejectedValue(new Error('offline'));
  await expect(probeHypersnapMailbox()).resolves.toEqual({ available: false, reason: 'unreachable' });
  expect(fetch).toHaveBeenCalledTimes(1);
});

const supported = (capabilities: Record<string, boolean> = {}) =>
  new Response(JSON.stringify({ protocol: HYPERSNAP_MAILBOX_PROTOCOL, enabled: true, capabilities }));
const routeKey = 'hh_hypersnap_mailbox_route_v1';

function mockNodes(answers: Record<string, () => Response | Promise<Response>>) {
  jest.mocked(fetch).mockImplementation(async (input) => {
    const url = String(input);
    const host = Object.keys(answers).find((origin) => url.startsWith(origin));
    if (!host) throw new Error(`unexpected ${url}`);
    return answers[host]();
  });
}

describe('automatic mailbox routing', () => {
  test('probes every candidate and pins the node with the most capabilities', async () => {
    values.set(routeKey, 'https://old.example'); // stale pin that no longer supports mail
    mockNodes({
      'https://old.example': () => new Response('', { status: 404 }),
      'https://haatz.quilibrium.com': () => supported({ encryptedEnvelopes: true }),
    });
    const candidates = getMailboxCandidateNodes();
    expect(candidates).toEqual(expect.arrayContaining(['https://old.example', 'https://haatz.quilibrium.com']));
    const route = await findMailboxRoute();
    expect(route).toMatchObject({ status: 'routed', mode: 'auto', url: 'https://haatz.quilibrium.com' });
    expect(values.get(routeKey)).toBe('https://haatz.quilibrium.com');
    expect(getMailboxNodeUrl()).toBe('https://haatz.quilibrium.com');
  });

  test('keeps a pinned node that still supports mail without probing others', async () => {
    values.set(routeKey, 'https://pinned.example');
    mockNodes({ 'https://pinned.example': () => supported({ encryptedEnvelopes: true, deviceKeys: true }) });
    await expect(findMailboxRoute()).resolves.toMatchObject({ status: 'routed', url: 'https://pinned.example' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test('reports no route and clears the pin when no node supports mail', async () => {
    values.set(routeKey, 'https://old.example');
    mockNodes({
      'https://old.example': () => Promise.reject(new Error('offline')),
      'https://haatz.quilibrium.com': () => new Response('', { status: 404 }),
    });
    const route = await findMailboxRoute();
    expect(route).toMatchObject({ status: 'none', mode: 'auto' });
    expect(route.probes.length).toBeGreaterThanOrEqual(2);
    expect(values.has(routeKey)).toBe(false);
  });

  test('a manual node replaces routing: one probe, never swapped for another node', async () => {
    saveMailboxNodeUrl('https://mine.example');
    mockNodes({ 'https://mine.example': () => new Response('', { status: 501 }) });
    await expect(findMailboxRoute()).resolves.toMatchObject({ status: 'none', mode: 'manual' });
    expect(fetch).toHaveBeenCalledTimes(1);
    clearManualMailboxNode();
    mockNodes({ 'https://haatz.quilibrium.com': () => supported() });
    await expect(findMailboxRoute()).resolves.toMatchObject({ status: 'routed', mode: 'auto' });
  });

  test('probes send no credentials', async () => {
    mockNodes({ 'https://haatz.quilibrium.com': () => supported() });
    await findMailboxRoute();
    for (const [, init] of jest.mocked(fetch).mock.calls) expect(init).toMatchObject({ credentials: 'omit' });
  });
});
