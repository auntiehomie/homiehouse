import type { Wallet } from "@rainbow-me/rainbowkit";
import {
  injectedWallet,
  walletConnectWallet,
} from "@rainbow-me/rainbowkit/wallets";

const isIOSDevice = () =>
  typeof navigator !== "undefined" &&
  (/iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

const isAndroidDevice = () =>
  typeof navigator !== "undefined" && /android/i.test(navigator.userAgent);

const isPhone = () => isIOSDevice() || isAndroidDevice();

// Desktop: keep pairing in RainbowKit's own QR UI. The built-in `walletConnect`
// wallet additionally creates a showQrModal connector that loads a second modal
// SDK; a distinct wallet ID avoids that while preserving WalletConnect support.
// Hidden on phones, where a QR code can't be scanned by the device showing it.
export const phoneWallet = (
  options: Parameters<typeof walletConnectWallet>[0],
): Wallet => ({
  ...walletConnectWallet(options),
  id: "homiehouse-phone-wallet",
  name: "WalletConnect",
  hidden: () => isPhone(),
});

// Phones: RainbowKit's built-in WalletConnect tile. Tapping it opens the
// WalletConnect wallet picker, which lists every WalletConnect wallet and
// deep-links into the one the user chooses, so any wallet can join.
// Hidden on desktop, where `phoneWallet` handles pairing by QR.
export const anyMobileWallet = (
  options: Parameters<typeof walletConnectWallet>[0],
): Wallet => ({
  ...walletConnectWallet(options),
  hidden: () => !isPhone(),
});

// "Browser Wallet" only works when a wallet has injected window.ethereum. On a
// phone that happens only inside a wallet app's own browser; elsewhere the tile
// is a dead button, so hide it there.
export const browserWallet = (): Wallet => ({
  ...injectedWallet(),
  hidden: () =>
    isPhone() &&
    typeof (globalThis as { ethereum?: unknown }).ethereum === "undefined",
});
