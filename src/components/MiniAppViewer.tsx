'use client';

import { ConnectButton, useConnectModal } from '@rainbow-me/rainbowkit';
import type {
  MiniAppHost,
  MiniAppHostCapability,
} from '@farcaster/miniapp-core';
import { useAccount, useSignMessage } from 'wagmi';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFarcasterAuth } from '@/lib/farcaster-auth';
import { getMiniAppIdentity, getMiniAppAuthMethod } from '@/lib/miniapp-auth';
import { signInToMiniApp } from '@/lib/miniapp-auth';
import { profileHref } from '@/lib/profile-links';
import { requestMiniAppComposeCast } from '@/lib/compose-modal-events';
import { MINI_APP_STALL_MS, shouldOfferBrowserFallback } from '@/lib/miniapp-load-fallback';
import { MiniAppEmbed } from './MiniAppEmbed';
import styles from './MiniAppViewer.module.css';

interface OpenMiniAppDetail {
  url: string;
  title?: string;
}

const BASE_CAPABILITIES: MiniAppHostCapability[] = [
  'actions.ready',
  'actions.openUrl',
  'actions.close',
  'actions.signIn',
  'actions.viewCast',
  'actions.viewProfile',
  'actions.composeCast',
  'actions.openMiniApp',
  'haptics.impactOccurred',
  'haptics.notificationOccurred',
  'haptics.selectionChanged',
];

function safeMiniAppUrl(value: string): string | null {
  try {
    getMiniAppIdentity(value);
    return new URL(value).toString();
  } catch {
    return null;
  }
}

function openExternalUrl(value: string): void {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
    window.open(url.toString(), '_blank', 'noopener,noreferrer');
  } catch {}
}

export default function MiniAppViewer({ clientFid = 0 }: { clientFid?: number }) {
  const router = useRouter();
  const { fid, username, displayName, pfpUrl, isAuthenticated } =
    useFarcasterAuth();
  const { connector, isConnected, address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const { openConnectModal } = useConnectModal();
  const [app, setApp] = useState<OpenMiniAppDetail | null>(null);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [ethProvider, setEthProvider] = useState<unknown>(null);
  // URL of the app that called sdk.actions.ready(), and of the app that hadn't
  // after MINI_APP_STALL_MS. Keyed by URL so opening another app resets both.
  const [readyUrl, setReadyUrl] = useState<string | null>(null);
  const [stalledUrl, setStalledUrl] = useState<string | null>(null);

  const close = useCallback(() => {
    setApp(null);
    setMinimized(false);
    setSignInError(null);
    setReadyUrl(null);
    setStalledUrl(null);
  }, []);

  const navigateToMiniApp = useCallback((url: string, title?: string) => {
    const safeUrl = safeMiniAppUrl(url);
    if (!safeUrl) return;
    setApp({ url: safeUrl, title });
    setMinimized(false);
    setSignInError(null);
    setReadyUrl(null);
    setStalledUrl(null);
  }, []);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<OpenMiniAppDetail>).detail;
      if (detail?.url) navigateToMiniApp(detail.url, detail.title);
    };
    window.addEventListener('hh:open-miniapp', onOpen);
    return () => window.removeEventListener('hh:open-miniapp', onOpen);
  }, [navigateToMiniApp]);

  const appUrl = app?.url ?? null;
  useEffect(() => {
    if (!appUrl) return;
    const timer = window.setTimeout(() => setStalledUrl(appUrl), MINI_APP_STALL_MS);
    return () => window.clearTimeout(timer);
  }, [appUrl]);

  useEffect(() => {
    if (!app || minimized) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [app, close, minimized]);

  useEffect(() => {
    let active = true;
    if (!connector || !isConnected) {
      setEthProvider(null);
      return;
    }
    connector
      .getProvider()
      .then(provider => {
        if (active) setEthProvider(provider);
      })
      .catch(() => {
        if (active) setEthProvider(null);
      });
    return () => {
      active = false;
    };
  }, [connector, isConnected]);

  const authorizeSignIn = useCallback(async ({
    miniAppUrl,
    expectedFid,
    options,
  }: {
    miniAppUrl: string;
    expectedFid: number;
    options: Parameters<MiniAppHost['signIn']>[0];
  }) => {
    setSignInError(null);
    try {
      if (!isAuthenticated || !fid || expectedFid !== fid) {
        throw new Error('Sign in to HomieHouse before signing in to this Mini App.');
      }
      if (!isConnected || !address) {
        throw new Error('Connect the wallet linked to your HomieHouse FID above, then tap Sign in again.');
      }

    const response = await fetch(`/api/auth/linked-accounts?address=${encodeURIComponent(address)}`, { cache: 'no-store' });
    const data = await response.json().catch(() => ({})) as {
      error?: string;
      accounts?: Array<{
        fid: number;
        link?: { linked?: boolean; method: string };
      }>;
    };
    if (!response.ok) {
      throw new Error(data.error || 'Hypersnap could not verify the connected wallet');
    }
    const authMethod = getMiniAppAuthMethod(data.accounts, expectedFid);
    if (authMethod !== 'custody' && authMethod !== 'authAddress') {
      throw new Error('The connected wallet must be the FID custody wallet or an approved Auth Address');
    }

      return await signInToMiniApp({
        miniAppUrl,
        expectedFid,
        options,
        address,
        authMethod,
        signMessage: message => signMessageAsync({ message }),
      });
    } catch (error) {
      // Embedded apps often swallow SDK errors and reset their loading spinner.
      // Tell the user what happened without passing session/signing keys.
      setSignInError(error instanceof Error ? error.message : 'Mini App sign-in failed. Please try again.');
      throw error;
    }
  }, [address, fid, isAuthenticated, isConnected, signMessageAsync]);

  const hostConfig = useMemo(() => {
    if (!app) return undefined;

    const capabilities: MiniAppHostCapability[] = ethProvider
      ? ['wallet.getEthereumProvider', ...BASE_CAPABILITIES]
      : BASE_CAPABILITIES;

    return {
      context: {
        client: {
          clientFid,
          added: false,
          platformType: /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
            ? ('mobile' as const)
            : ('web' as const),
        },
        user: {
          fid: isAuthenticated ? (fid ?? 0) : 0,
          username: isAuthenticated ? (username ?? undefined) : undefined,
          displayName: isAuthenticated
            ? (displayName ?? undefined)
            : undefined,
          pfpUrl: isAuthenticated ? (pfpUrl ?? undefined) : undefined,
        },
        location: {
          type: 'open_miniapp' as const,
          referrerDomain: window.location.hostname,
        },
        features: {
          haptics: typeof navigator.vibrate === 'function',
        },
      },
      ethProvider: ethProvider as Parameters<
        typeof import('@farcaster/miniapp-host').exposeToIframe
      >[0]['ethProvider'],
      authorizeSignIn,
      overrides: {
        close,
        ready: async () => {
          setReadyUrl(app.url);
        },
        openUrl: openExternalUrl,
        viewCast: async ({ hash }: { hash: string }) => {
          setMinimized(true);
          router.push(`/cast/${hash}`);
        },
        viewProfile: async ({ fid: profileFid }: { fid: number }) => {
          // Keep the iframe and its host bridge mounted while the user acts on
          // the profile. Mini Apps commonly return here to re-check a follow.
          setMinimized(true);
          router.push(profileHref({ fid: profileFid }));
        },
        composeCast: (async (options: {
          text?: string;
          embeds?: string[];
          close?: boolean;
          channelKey?: string;
        }) => {
          const result = await requestMiniAppComposeCast(options);

          if (options.close) {
            close();
            return undefined;
          }
          return result ?? { cast: null };
        }) as MiniAppHost['composeCast'],
        openMiniApp: async ({ url }: { url: string }) => {
          navigateToMiniApp(url);
        },
        impactOccurred: async () => {
          navigator.vibrate?.(12);
        },
        notificationOccurred: async () => {
          navigator.vibrate?.([20, 30, 20]);
        },
        selectionChanged: async () => {
          navigator.vibrate?.(8);
        },
        getCapabilities: async () => capabilities,
        getChains: async () =>
          ethProvider
            ? ['eip155:1', 'eip155:10', 'eip155:137', 'eip155:8453', 'eip155:42161']
            : [],
      },
    };
  }, [
    app,
    close,
    clientFid,
    displayName,
    ethProvider,
    fid,
    isAuthenticated,
    navigateToMiniApp,
    pfpUrl,
    authorizeSignIn,
    router,
    username,
  ]);

  if (!app || !hostConfig) return null;

  let domain = app.url;
  try {
    domain = new URL(app.url).hostname;
  } catch {}

  if (minimized) {
    return (
      <>
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: -10000,
            top: 0,
            width: 1,
            height: 1,
            overflow: 'hidden',
            opacity: 0,
            pointerEvents: 'none',
          }}
        >
          <MiniAppEmbed
            key={app.url}
            snapUrl={app.url}
            title={app.title || `Mini App from ${domain}`}
            hostConfig={hostConfig}
            className="min-h-0 flex-1"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setMinimized(false);
            window.dispatchEvent(new Event('hh:miniapp:resume'));
          }}
          className="fixed left-1/2 z-[10001] -translate-x-1/2 rounded-full border border-zinc-600 bg-zinc-900 px-4 py-2 text-sm font-semibold text-white shadow-lg"
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 84px)' }}
        >
          Return to {app.title || 'Mini App'}
        </button>
      </>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[10000] flex flex-col bg-black"
      role="dialog"
      aria-modal="true"
      aria-label={app.title || `Mini App from ${domain}`}
    >
      <header
        className={`flex shrink-0 items-center gap-3 border-b border-zinc-800 bg-zinc-950 px-3 pb-3 ${styles.header}`}
      >
        <button
          type="button"
          onClick={close}
          autoFocus
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-zinc-700 bg-zinc-900 text-xl text-white"
          aria-label="Close Mini App"
        >
          ×
        </button>
        <div className="min-w-0 flex-1 text-center">
          <div className={`truncate ${styles.title}`}>
            {app.title || 'Mini App'}
          </div>
          <div className={`truncate ${styles.domain}`}>{domain}</div>
        </div>
        <div className="shrink-0">
          <ConnectButton
            accountStatus="avatar"
            chainStatus="none"
            showBalance={false}
          />
        </div>
      </header>

      {!isAuthenticated && (
        <div className="border-b border-amber-800 bg-amber-950 px-4 py-2 text-center text-sm text-amber-100">
          Sign in to HomieHouse to share your social identity with this Mini App.
        </div>
      )}
      {isAuthenticated && !isConnected && (
        <div className="flex items-center justify-center gap-2 border-b border-amber-800 bg-amber-950 px-3 py-2 text-sm text-amber-100">
          <span>Connect your linked wallet to sign in to Mini Apps.</span>
          {openConnectModal && (
            <button type="button" className="shrink-0 rounded-md border border-amber-500 px-2 py-1 font-semibold" onClick={() => openConnectModal()}>
              Connect wallet
            </button>
          )}
        </div>
      )}
      {signInError && (
        <div role="alert" className="flex items-start gap-3 border-b border-red-800 bg-red-950 px-3 py-2 text-sm text-red-100">
          <span className="min-w-0 flex-1">{signInError}</span>
          <button type="button" onClick={() => setSignInError(null)} aria-label="Dismiss Mini App sign-in error" className="shrink-0 font-bold">×</button>
        </div>
      )}

      {shouldOfferBrowserFallback({ url: app.url, stalledUrl, readyUrl }) && (
        <div className="flex items-center justify-center gap-2 border-b border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200">
          <span>Still blank? This site may not open inside HomieHouse.</span>
          <button
            type="button"
            className="shrink-0 rounded-md border border-zinc-500 px-2 py-1 font-semibold"
            onClick={() => {
              openExternalUrl(app.url);
              close();
            }}
          >
            Open in browser
          </button>
        </div>
      )}

      <MiniAppEmbed
        key={app.url}
        snapUrl={app.url}
        title={app.title || `Mini App from ${domain}`}
        hostConfig={hostConfig}
        className="min-h-0 flex-1"
      />
    </div>
  );
}
