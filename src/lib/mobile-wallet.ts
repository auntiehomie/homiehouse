/**
 * Mobile wallet helpers.
 *
 * On a phone there is usually no injected wallet (window.ethereum), so every
 * RainbowKit tile has to hand off to a wallet app: a WalletConnect deep link,
 * a universal link, or a popup. In-app browsers (Instagram, X, Telegram,
 * Facebook, TikTok, LinkedIn...) silently block those hand-offs, so the
 * wallet buttons look dead. The dependable path on a phone is to open
 * Homiehouse inside the wallet's own browser, where a wallet is injected.
 */

export type InAppBrowser =
  | 'Instagram'
  | 'Facebook'
  | 'X'
  | 'Telegram'
  | 'TikTok'
  | 'LinkedIn'
  | 'Snapchat'
  | 'Discord';

export interface MobileWalletContext {
  mobile: boolean;
  ios: boolean;
  android: boolean;
  hasInjectedWallet: boolean;
  inAppBrowser: InAppBrowser | null;
}

const IN_APP_PATTERNS: Array<[InAppBrowser, RegExp]> = [
  ['Instagram', /Instagram/i],
  ['Facebook', /FBAN|FBAV|FB_IAB|FBIOS/i],
  ['X', /Twitter|TwitterAndroid/i],
  ['Telegram', /Telegram/i],
  ['TikTok', /musical_ly|BytedanceWebview|TikTok/i],
  ['LinkedIn', /LinkedInApp/i],
  ['Snapchat', /Snapchat/i],
  ['Discord', /Discord/i],
];

export function detectInAppBrowser(userAgent: string): InAppBrowser | null {
  for (const [name, pattern] of IN_APP_PATTERNS) {
    if (pattern.test(userAgent)) return name;
  }
  return null;
}

export function detectMobileWalletContext(input: {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
  hasEthereum: boolean;
}): MobileWalletContext {
  const ua = input.userAgent || '';
  const android = /android/i.test(ua);
  // iPadOS reports itself as a Mac; touch points give it away.
  const ios =
    /iPhone|iPad|iPod/i.test(ua) ||
    (input.platform === 'MacIntel' && (input.maxTouchPoints ?? 0) > 1);
  return {
    mobile: android || ios,
    ios,
    android,
    hasInjectedWallet: input.hasEthereum,
    inAppBrowser: detectInAppBrowser(ua),
  };
}

export function readMobileWalletContext(): MobileWalletContext {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { mobile: false, ios: false, android: false, hasInjectedWallet: false, inAppBrowser: null };
  }
  return detectMobileWalletContext({
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
    hasEthereum: typeof (window as { ethereum?: unknown }).ethereum !== 'undefined',
  });
}

export interface WalletBrowserLink {
  id: 'metamask' | 'base' | 'trust';
  name: string;
  href: string;
}

/** Deep links that open `pageUrl` inside a wallet app's built-in browser. */
export function walletBrowserLinks(pageUrl: string): WalletBrowserLink[] {
  const withoutScheme = pageUrl.replace(/^https?:\/\//i, '');
  return [
    // https://docs.metamask.io/sdk/guides/use-deeplinks
    { id: 'metamask', name: 'MetaMask', href: `https://link.metamask.io/dapp/${withoutScheme}` },
    // Base app / Coinbase Wallet dapp browser
    { id: 'base', name: 'Base / Coinbase Wallet', href: `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(pageUrl)}` },
    // https://developer.trustwallet.com/developer/develop-for-trust/deeplinking
    { id: 'trust', name: 'Trust Wallet', href: `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(pageUrl)}` },
  ];
}
