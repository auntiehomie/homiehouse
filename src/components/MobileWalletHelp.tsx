"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAccount } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import {
  readMobileWalletContext,
  walletBrowserLinks,
  type MobileWalletContext,
} from "@/lib/mobile-wallet";
import { trackEvent } from "@/lib/analytics-events";

/**
 * Shown above RainbowKit's connect sheet on phones with no injected wallet.
 * Those tiles depend on deep links and popups that in-app browsers block, so
 * this offers links that open Homiehouse inside a wallet's own browser.
 */
export default function MobileWalletHelp() {
  const { connectModalOpen } = useConnectModal();
  const { isConnected } = useAccount();
  const [ctx, setCtx] = useState<MobileWalletContext | null>(null);
  const [copied, setCopied] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (connectModalOpen) setCtx(readMobileWalletContext());
    else {
      setCopied(false);
      setDismissed(false);
    }
  }, [connectModalOpen]);

  // Get out of the way once the user picks WalletConnect: its own wallet
  // picker opens full screen and this banner would cover its header.
  useEffect(() => {
    if (!connectModalOpen) return;
    const onPick = (event: Event) => {
      const target = event.target as Element | null;
      if (target?.closest?.('[data-testid="rk-wallet-option-walletConnect"]'))
        setDismissed(true);
    };
    document.addEventListener("click", onPick, true);
    return () => document.removeEventListener("click", onPick, true);
  }, [connectModalOpen]);

  if (
    !connectModalOpen ||
    dismissed ||
    isConnected ||
    !ctx?.mobile ||
    ctx.hasInjectedWallet
  )
    return null;
  if (typeof document === "undefined") return null;

  const pageUrl = window.location.href;
  const links = walletBrowserLinks(pageUrl);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
    } catch {
      window.prompt("Copy this link", pageUrl);
    }
  }

  return createPortal(
    <div
      role="region"
      aria-label="Wallet help for phones"
      className="hh-mobile-wallet-help"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        className="hh-mobile-wallet-help-close"
        aria-label="Hide wallet help"
        onClick={() => setDismissed(true)}
      >
        ×
      </button>
      <strong>
        {ctx.inAppBrowser
          ? `${ctx.inAppBrowser}'s built-in browser blocks wallet apps.`
          : "Wallet not opening?"}
      </strong>
      <span>
        Tap WalletConnect to pick any wallet, or open Homiehouse in your wallet
        app&rsquo;s browser.
      </span>
      <div className="hh-mobile-wallet-help-links">
        {links.map((link) => (
          <a
            key={link.id}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              trackEvent("wallet_browser_handoff", { wallet: link.id })
            }
          >
            {link.name}
          </a>
        ))}
        <button type="button" onClick={() => void copyLink()}>
          {copied ? "Link copied" : "Copy link"}
        </button>
      </div>
      {ctx.inAppBrowser && (
        <span className="hh-mobile-wallet-help-note">
          Or use the &hellip; menu and choose &ldquo;Open in{" "}
          {ctx.ios ? "Safari" : "browser"}&rdquo;.
        </span>
      )}
    </div>,
    document.body,
  );
}
