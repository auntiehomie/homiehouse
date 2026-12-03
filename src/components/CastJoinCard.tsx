'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useFarcasterAuth } from '@/lib/farcaster-auth';
import { trackEvent } from '@/lib/analytics-events';
import FarcasterLogin from './FarcasterLogin';

/**
 * Shown to signed-out visitors who land on a cast from a shared link (the
 * site's main way in). Turns a one-page visit into a sign-in.
 */
export default function CastJoinCard({ authorName, replyCount }: { authorName?: string; replyCount?: number }) {
  const { isAuthenticated } = useFarcasterAuth();
  const [mounted, setMounted] = useState(false);
  const [showLogin, setShowLogin] = useState(false);

  // Auth lives in localStorage, so wait for the client to avoid flashing the
  // card at signed-in users during hydration.
  useEffect(() => { setMounted(true); }, []);
  if (!mounted || isAuthenticated) return null;

  const who = authorName ? authorName : 'this conversation';
  const replies = replyCount && replyCount > 0 ? `${replyCount} ${replyCount === 1 ? 'reply' : 'replies'} so far. ` : '';

  return (
    <aside
      aria-label="Join HomieHouse"
      style={{
        margin: '0 16px 16px',
        padding: '16px 18px',
        borderRadius: 16,
        border: '1px solid color-mix(in srgb, var(--accent) 45%, var(--border))',
        background: 'color-mix(in srgb, var(--accent) 10%, var(--surface))',
      }}
    >
      <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-on-dark)', marginBottom: 4 }}>
        Join the conversation
      </div>
      <p style={{ margin: '0 0 14px', fontSize: 14, lineHeight: 1.5, color: 'var(--muted-on-dark)' }}>
        {replies}Sign in with your Farcaster account to reply to {who}, like casts, and follow people. HomieHouse also has free courses where you can earn HH2.
      </p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => { trackEvent('join_cta_clicked', { surface: 'cast', action: 'sign_in' }); setShowLogin(true); }}
          style={{ flex: '1 1 160px', minHeight: 44, borderRadius: 12, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}
        >
          Sign in to reply
        </button>
        <Link
          href="/learn"
          onClick={() => trackEvent('join_cta_clicked', { surface: 'cast', action: 'learn' })}
          style={{ flex: '1 1 140px', minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12, border: '1px solid var(--border)', color: 'var(--text-on-dark)', fontSize: 15, fontWeight: 600, textDecoration: 'none' }}
        >
          Explore courses
        </Link>
      </div>
      {showLogin && (
        <FarcasterLogin
          modal
          onDismiss={() => setShowLogin(false)}
          onLogin={() => setShowLogin(false)}
        />
      )}
    </aside>
  );
}
