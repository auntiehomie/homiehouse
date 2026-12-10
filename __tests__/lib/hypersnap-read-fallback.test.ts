/** @jest-environment node */
const originalEnv = { ...process.env };
const originalFetch = global.fetch;
let fetchMock: jest.Mock;

beforeEach(() => {
  jest.resetModules();
  process.env.MY_HYPERSNAP_NODE_URL = 'https://rpc.homiehouse.xyz';
  process.env.HYPERSNAP_FALLBACK_URL = 'https://haatz.example';
  fetchMock = jest.fn();
  global.fetch = fetchMock;
});
afterEach(() => { process.env = { ...originalEnv }; global.fetch = originalFetch; });

const vercel404 = () => new Response('The page could not be found', { status: 404, headers: { 'x-vercel-error': 'NOT_FOUND' } });

it('retries reads on the fallback node when the personal proxy has no route (user search)', async () => {
  fetchMock.mockResolvedValueOnce(vercel404());
  fetchMock.mockResolvedValueOnce(Response.json({ result: { users: [{ fid: 3, username: 'balajis' }] } }));
  const { searchUsers } = await import('@/lib/hypersnap');
  const data = await searchUsers('bala', 5);
  expect(fetchMock.mock.calls[0][0]).toMatch(/^https:\/\/rpc\.homiehouse\.xyz\/v2\/farcaster\/user\/search/);
  expect(fetchMock.mock.calls[1][0]).toMatch(/^https:\/\/haatz\.example\/v2\/farcaster\/user\/search/);
  expect(JSON.stringify(data)).toContain('balajis');
});

it('does not retry writes on the fallback node', async () => {
  fetchMock.mockResolvedValueOnce(new Response('nope', { status: 500 }));
  const { hypersnapFetch } = await import('@/lib/hypersnap');
  await expect(hypersnapFetch('/v1/thing', { method: 'POST' })).rejects.toThrow(/500/);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('treats a proxy routing 404 as unknown, not "not following"', async () => {
  fetchMock.mockResolvedValueOnce(vercel404());
  fetchMock.mockResolvedValueOnce(Response.json({ data: {} }));
  const { fetchFollowStatus } = await import('@/lib/hypersnap');
  await expect(fetchFollowStatus(1, 2)).resolves.toBe(true);
  expect(fetchMock.mock.calls[1][0]).toMatch(/^https:\/\/haatz\.example\/v1\/linkById/);
});

it('still reports not following when the node itself returns 404', async () => {
  fetchMock.mockResolvedValueOnce(new Response('', { status: 404 }));
  const { fetchFollowStatus } = await import('@/lib/hypersnap');
  await expect(fetchFollowStatus(1, 2)).resolves.toBe(false);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

const nodeNotFound = () => Response.json(
  { error: 'Failed to get link', error_detail: 'status: NotFound, message: "cast not found", details: [], metadata: MetadataMap { headers: {} }' },
  { status: 400 },
);

it('reads the node\'s 400 NotFound as "not following" for a native FID without trying the fallback', async () => {
  fetchMock.mockResolvedValueOnce(nodeNotFound());
  const { fetchFollowStatus } = await import('@/lib/hypersnap');
  await expect(fetchFollowStatus(1, 4_294_967_433)).resolves.toBe(false);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][0]).toContain('target_fid=4294967433');
});

it('reads the node\'s 400 NotFound as "not following" when the viewer is native', async () => {
  fetchMock.mockResolvedValueOnce(nodeNotFound());
  const { fetchFollowStatus } = await import('@/lib/hypersnap');
  await expect(fetchFollowStatus(4_294_967_433, 2)).resolves.toBe(false);
  expect(fetchMock.mock.calls[0][0]).toContain('fid=4294967433');
});

it('reports a native follow that exists', async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ data: { type: 'MESSAGE_TYPE_LINK_ADD' } }));
  const { fetchFollowStatus } = await import('@/lib/hypersnap');
  await expect(fetchFollowStatus(1, 4_294_967_433)).resolves.toBe(true);
});

it('still treats other node 400s as unknown and tries the fallback', async () => {
  fetchMock.mockResolvedValueOnce(Response.json(
    { error: 'Failed to get link', error_detail: 'status: InvalidArgument, message: "no shard store for fid"' },
    { status: 400 },
  ));
  fetchMock.mockResolvedValueOnce(new Response('', { status: 503 }));
  const { fetchFollowStatus } = await import('@/lib/hypersnap');
  await expect(fetchFollowStatus(1, 4_294_967_433)).rejects.toThrow();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
