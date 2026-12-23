const mockFetch = jest.fn();
jest.mock('@/lib/hypersnap-nodes', () => ({
  fetchFromHypersnapNodes: (...args: unknown[]) => mockFetch(...args),
}));

import { custodyAddressOf, custodyFidOf } from '@/lib/farcaster-custody';

const OLD = '0x1111111111111111111111111111111111111111';
const NEW = '0x2222222222222222222222222222222222222222';
const OTHER = '0x3333333333333333333333333333333333333333';
const NATIVE_FID = 2 ** 32 + 7;

function json(body: unknown, status = 200) {
  return { response: new Response(JSON.stringify(body), { status }) };
}

function idEvent(fid: number, to: string, eventType: string, blockNumber: number, logIndex = 0) {
  return {
    type: 'EVENT_TYPE_ID_REGISTER',
    fid,
    blockNumber,
    logIndex,
    idRegisterEventBody: { to, eventType, from: '0x' },
  };
}

/** Route mocked node requests by path. */
function routes(handlers: Record<string, (url: URL) => unknown>) {
  mockFetch.mockImplementation(async (path: string) => {
    const url = new URL(path, 'http://node');
    const handler = handlers[url.pathname];
    if (!handler) return json({ errCode: 'not_found', details: 'not found' }, 404);
    const result = handler(url);
    return result && typeof result === 'object' && 'response' in result ? result : json(result);
  });
}

beforeEach(() => mockFetch.mockReset());

describe('custodyAddressOf (legacy FIDs)', () => {
  it('uses the latest custody event Hypersnap holds, not Optimism', async () => {
    routes({
      '/v1/onChainEventsByFid': (url) => {
        expect(url.searchParams.get('fid')).toBe('42');
        expect(url.searchParams.get('event_type')).toBe('EVENT_TYPE_ID_REGISTER');
        return {
          events: [
            idEvent(42, NEW, 'ID_REGISTER_EVENT_TYPE_TRANSFER', 200, 3),
            idEvent(42, OLD, 'ID_REGISTER_EVENT_TYPE_REGISTER', 100),
            idEvent(42, OTHER, 'ID_REGISTER_EVENT_TYPE_CHANGE_RECOVERY', 300),
          ],
        };
      },
    });
    await expect(custodyAddressOf(42)).resolves.toBe(NEW);
  });

  it('orders events in the same block by log index', async () => {
    routes({
      '/v1/onChainEventsByFid': () => ({
        events: [
          idEvent(42, NEW, 'ID_REGISTER_EVENT_TYPE_TRANSFER', 200, 9),
          idEvent(42, OTHER, 'ID_REGISTER_EVENT_TYPE_TRANSFER', 200, 2),
        ],
      }),
    });
    await expect(custodyAddressOf(42)).resolves.toBe(NEW);
  });

  it('follows page tokens', async () => {
    routes({
      '/v1/onChainEventsByFid': (url) =>
        url.searchParams.get('pageToken') === 'next'
          ? { events: [idEvent(42, NEW, 'ID_REGISTER_EVENT_TYPE_TRANSFER', 500)] }
          : { events: [idEvent(42, OLD, 'ID_REGISTER_EVENT_TYPE_REGISTER', 100)], nextPageToken: 'next' },
    });
    await expect(custodyAddressOf(42)).resolves.toBe(NEW);
  });

  it('returns null for a FID Hypersnap does not know', async () => {
    routes({ '/v1/onChainEventsByFid': () => ({ events: [] }) });
    await expect(custodyAddressOf(42)).resolves.toBeNull();
  });

  it('throws when the node fails, rather than guessing', async () => {
    routes({ '/v1/onChainEventsByFid': () => json({ details: 'boom' }, 500) });
    await expect(custodyAddressOf(42)).rejects.toThrow('Hypersnap custody lookup failed (500).');
  });

  it('uses the native registry for native FIDs', async () => {
    routes({
      '/v1/nativeAccount': (url) => {
        expect(url.searchParams.get('fid')).toBe(String(NATIVE_FID));
        return { fid: NATIVE_FID, custodyAddress: OLD };
      },
    });
    await expect(custodyAddressOf(NATIVE_FID)).resolves.toBe(OLD);
  });
});

describe('custodyFidOf', () => {
  it('finds the legacy FID a wallet holds on Hypersnap', async () => {
    routes({
      '/v1/onChainIdRegistryEventByAddress': () => idEvent(42, OLD, 'ID_REGISTER_EVENT_TYPE_REGISTER', 100),
      '/v1/onChainEventsByFid': () => ({ events: [idEvent(42, OLD, 'ID_REGISTER_EVENT_TYPE_REGISTER', 100)] }),
    });
    await expect(custodyFidOf(OLD)).resolves.toBe(42);
  });

  it('ignores a FID the wallet has since transferred away', async () => {
    routes({
      '/v1/onChainIdRegistryEventByAddress': () => idEvent(42, OLD, 'ID_REGISTER_EVENT_TYPE_REGISTER', 100),
      '/v1/onChainEventsByFid': () => ({
        events: [
          idEvent(42, OLD, 'ID_REGISTER_EVENT_TYPE_REGISTER', 100),
          idEvent(42, NEW, 'ID_REGISTER_EVENT_TYPE_TRANSFER', 200),
        ],
      }),
    });
    await expect(custodyFidOf(OLD)).resolves.toBeNull();
  });

  it('falls back to a native FID', async () => {
    routes({
      '/v1/nativeAccount': () => ({ fid: NATIVE_FID, custodyAddress: OLD }),
    });
    await expect(custodyFidOf(OLD)).resolves.toBe(NATIVE_FID);
  });

  it('prefers the legacy FID when a wallet has both', async () => {
    routes({
      '/v1/onChainIdRegistryEventByAddress': () => idEvent(42, OLD, 'ID_REGISTER_EVENT_TYPE_REGISTER', 100),
      '/v1/onChainEventsByFid': () => ({ events: [idEvent(42, OLD, 'ID_REGISTER_EVENT_TYPE_REGISTER', 100)] }),
      '/v1/nativeAccount': () => ({ fid: NATIVE_FID, custodyAddress: OLD }),
    });
    await expect(custodyFidOf(OLD)).resolves.toBe(42);
  });

  it('returns null when the wallet holds no FID', async () => {
    routes({});
    await expect(custodyFidOf(OTHER)).resolves.toBeNull();
  });
});
