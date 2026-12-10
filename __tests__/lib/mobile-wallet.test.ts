import { detectInAppBrowser, detectMobileWalletContext, walletBrowserLinks } from '@/lib/mobile-wallet';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPHONE_INSTAGRAM =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0.0';
const ANDROID_TELEGRAM =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 Telegram-Android/11.5.0';
const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

describe('mobile wallet context', () => {
  it('flags a phone with no injected wallet', () => {
    const ctx = detectMobileWalletContext({ userAgent: IPHONE_SAFARI, hasEthereum: false });
    expect(ctx).toMatchObject({ mobile: true, ios: true, hasInjectedWallet: false, inAppBrowser: null });
  });

  it('recognises in-app browsers that block wallet hand-offs', () => {
    expect(detectInAppBrowser(IPHONE_INSTAGRAM)).toBe('Instagram');
    expect(detectMobileWalletContext({ userAgent: ANDROID_TELEGRAM, hasEthereum: false })).toMatchObject({
      mobile: true, android: true, inAppBrowser: 'Telegram',
    });
    expect(detectInAppBrowser(IPHONE_SAFARI)).toBeNull();
  });

  it('treats an iPad reporting as a Mac as mobile, but not a real Mac', () => {
    expect(detectMobileWalletContext({ userAgent: MAC_CHROME, platform: 'MacIntel', maxTouchPoints: 5, hasEthereum: false }).mobile).toBe(true);
    expect(detectMobileWalletContext({ userAgent: MAC_CHROME, platform: 'MacIntel', maxTouchPoints: 0, hasEthereum: true }).mobile).toBe(false);
  });

  it('builds wallet-browser links that carry the current page', () => {
    const links = walletBrowserLinks('https://homiehouse.lol/learn?x=1');
    expect(links.map((l) => l.id)).toEqual(['metamask', 'base', 'trust']);
    expect(links[0].href).toBe('https://link.metamask.io/dapp/homiehouse.lol/learn?x=1');
    expect(links[1].href).toBe('https://go.cb-w.com/dapp?cb_url=https%3A%2F%2Fhomiehouse.lol%2Flearn%3Fx%3D1');
    expect(links[2].href).toBe('https://link.trustwallet.com/open_url?coin_id=60&url=https%3A%2F%2Fhomiehouse.lol%2Flearn%3Fx%3D1');
  });
});
