import type { Wallet } from '@rainbow-me/rainbowkit';
import { injectedWallet, walletConnectWallet } from '@rainbow-me/rainbowkit/wallets';

const isIOSDevice = () =>
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

// Keep pairing in RainbowKit's QR UI. The built-in `walletConnect` wallet
// additionally creates a showQrModal connector that loads a second modal SDK.
// A distinct wallet ID avoids that extra connector while preserving WC support.
//
// On phones there is no QR to scan, so the tile needs a mobile URI or it does
// nothing when tapped. Android hands a raw `wc:` link to its app chooser; iOS
// has no system handler for `wc:`, so the tile is hidden there and phone users
// get the wallet-browser links from MobileWalletHelp instead.
export const phoneWallet = (options: Parameters<typeof walletConnectWallet>[0]): Wallet => ({
  ...walletConnectWallet(options),
  id: 'homiehouse-phone-wallet',
  name: 'WalletConnect',
  mobile: { getUri: (uri: string) => uri },
  hidden: () => isIOSDevice(),
});

const isAndroidDevice = () =>
  typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);

// "Browser Wallet" only works when a wallet has injected window.ethereum. On a
// phone that happens only inside a wallet app's own browser; elsewhere the tile
// is a dead button, so hide it there.
export const browserWallet = (): Wallet => ({
  ...injectedWallet(),
  hidden: () =>
    (isIOSDevice() || isAndroidDevice()) &&
    typeof (globalThis as { ethereum?: unknown }).ethereum === 'undefined',
});
