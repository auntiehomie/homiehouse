'use client';

import Link from 'next/link';
import { useFarcasterAuth } from '@/lib/farcaster-auth';
import { trackEvent } from '@/lib/analytics-events';
import SignInButton from './SignInButton';
import TrendingCastList from './TrendingCastList';

const card: React.CSSProperties = {
  padding: '16px 18px',
  borderRadius: 16,
  border: '1px solid var(--border)',
  background: 'var(--surface)',
};

/**
 * Right-hand column for wide desktop screens. The app is phone-first, so on a
 * wide monitor the main column used to sit alone in empty space (desktop
 * visitors viewed about 4 pages vs 12 on phones). This fills the space with
 * next steps: join (guests), start a course, and what's trending.
 */
export default function DesktopRail({ surface, excludeHash, stickyTop = 16 }: { surface: 'feed' | 'cast'; excludeHash?: string; stickyTop?: number }) {
  const { isAuthenticated } = useFarcasterAuth();

  return (
    <aside
      aria-label="More on HomieHouse"
      style={{ width: 300, flexShrink: 0, position: 'sticky', top: stickyTop, maxHeight: `calc(100vh - ${stickyTop + 16}px)`, overflowY: 'auto', scrollbarWidth: 'none', display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 24 }}
    >
      {!isAuthenticated && (
        <div style={{ ...card, borderColor: 'color-mix(in srgb, var(--accent) 45%, var(--border))', background: 'color-mix(in srgb, var(--accent) 10%, var(--surface))' }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-on-dark)', marginBottom: 6 }}>New to HomieHouse?</div>
          <p style={{ margin: '0 0 12px', fontSize: 13, lineHeight: 1.5, color: 'var(--muted-on-dark)' }}>
            Sign in with Farcaster to post, reply and get your own feed.
          </p>
          <SignInButton />
        </div>
      )}

      <div style={card}>
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--accent)', marginBottom: 6 }}>Learn something today</div>
        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-on-dark)', lineHeight: 1.35 }}>Wallet Safety Before Your First Dollar</div>
        <p style={{ margin: '6px 0 12px', fontSize: 12, color: 'var(--muted-on-dark)' }}>Free · 12 min · swipe cards + quiz</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link
            href="/learn/library/wallet-basics"
            onClick={() => trackEvent('join_cta_clicked', { surface, action: 'rail_course' })}
            style={{ display: 'inline-flex', alignItems: 'center', minHeight: 38, padding: '0 14px', borderRadius: 10, background: 'var(--accent)', color: '#fff', fontSize: 13, fontWeight: 700, textDecoration: 'none' }}
          >
            Start →
          </Link>
          <Link
            href="/learn"
            onClick={() => trackEvent('join_cta_clicked', { surface, action: 'rail_catalog' })}
            style={{ display: 'inline-flex', alignItems: 'center', minHeight: 38, padding: '0 14px', borderRadius: 10, border: '1px solid var(--border)', color: 'var(--text-on-dark)', fontSize: 13, fontWeight: 600, textDecoration: 'none' }}
          >
            All courses
          </Link>
        </div>
      </div>

      <TrendingCastList surface={surface} limit={4} excludeHash={excludeHash} title="Trending now" showFeedLink={surface !== 'feed'} />
    </aside>
  );
}
