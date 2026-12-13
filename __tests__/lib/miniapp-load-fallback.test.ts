import { MINI_APP_STALL_MS, shouldOfferBrowserFallback } from '@/lib/miniapp-load-fallback';

const URL_A = 'https://quilcast.com/c/abc';
const URL_B = 'https://example.com/app';

test('waits a few seconds before offering the browser', () => {
  expect(MINI_APP_STALL_MS).toBeGreaterThanOrEqual(5000);
});

test('offers the browser only when the open app stalled and never called ready', () => {
  expect(shouldOfferBrowserFallback({ url: URL_A, stalledUrl: null, readyUrl: null })).toBe(false);
  expect(shouldOfferBrowserFallback({ url: URL_A, stalledUrl: URL_A, readyUrl: null })).toBe(true);
  expect(shouldOfferBrowserFallback({ url: URL_A, stalledUrl: URL_A, readyUrl: URL_A })).toBe(false);
});

test('ignores stall or ready state left over from another app', () => {
  expect(shouldOfferBrowserFallback({ url: URL_B, stalledUrl: URL_A, readyUrl: null })).toBe(false);
  expect(shouldOfferBrowserFallback({ url: URL_A, stalledUrl: URL_A, readyUrl: URL_B })).toBe(true);
  expect(shouldOfferBrowserFallback({ url: null, stalledUrl: URL_A, readyUrl: null })).toBe(false);
});
