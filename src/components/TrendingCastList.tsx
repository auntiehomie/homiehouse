'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { trackEvent } from '@/lib/analytics-events';

interface TrendingCast {
  hash: string;
  text?: string;
  author?: { fid?: number; username?: string; display_name?: string; pfp_url?: string };
  reactions?: { likes_count?: number; recasts_count?: number; likes?: number; recasts?: number };
  replies?: { count?: number };
}

const truncate = (text: string, max: number) => (text.length > max ? `${text.slice(0, max).trimEnd()}…` : text);

/** Keep only casts worth showing a newcomer: real text, a real author, not the current cast. */
export function pickTrendingCasts(casts: unknown, options: { limit: number; excludeHash?: string }): TrendingCast[] {
  if (!Array.isArray(casts)) return [];
  const seen = new Set<string>();
  const out: TrendingCast[] = [];
  for (const raw of casts as TrendingCast[]) {
    if (!raw || typeof raw.hash !== 'string' || !raw.hash || seen.has(raw.hash)) continue;
    if (options.excludeHash && raw.hash.toLowerCase() === options.excludeHash.toLowerCase()) continue;
    const text = typeof raw.text === 'string' ? raw.text.trim() : '';
    if (text.length < 20) continue;
    if (!raw.author?.username && !raw.author?.display_name) continue;
    seen.add(raw.hash);
    out.push(raw);
    if (out.length >= options.limit) break;
  }
  return out;
}

/**
 * Live trending casts, each linking to its cast page. Gives visitors (signed
 * in or not) something real to tap next instead of a dead end. Renders
 * nothing if the feed can't be loaded; never shows placeholder casts.
 */
export default function TrendingCastList({
  limit = 4,
  excludeHash,
  title = 'Trending on HomieHouse',
  surface,
  showFeedLink = true,
}: {
  limit?: number;
  excludeHash?: string;
  title?: string;
  /** Analytics label for where the list is shown. */
  surface: 'home' | 'cast' | 'feed';
  showFeedLink?: boolean;
}) {
  const [casts, setCasts] = useState<TrendingCast[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/trending?limit=${limit + 6}`)
      .then(r => (r.ok ? r.json() : null))
      .then(data => { if (!cancelled) setCasts(pickTrendingCasts(data?.data ?? data?.casts, { limit, excludeHash })); })
      .catch(() => { if (!cancelled) setCasts([]); });
    return () => { cancelled = true; };
  }, [limit, excludeHash]);

  if (casts !== null && casts.length === 0) return null;

  return (
    <section aria-label={title} style={{ width: '100%' }}>
      <h2 style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted-on-dark, #71717a)', margin: '0 0 12px' }}>
        {title}
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {casts === null
          ? Array.from({ length: Math.min(limit, 3) }, (_, i) => (
              <div key={i} aria-hidden="true" style={{ height: 86, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }} />
            ))
          : casts.map(cast => {
              const author = cast.author ?? {};
              const likes = cast.reactions?.likes_count ?? cast.reactions?.likes ?? 0;
              const recasts = cast.reactions?.recasts_count ?? cast.reactions?.recasts ?? 0;
              return (
                <Link
                  key={cast.hash}
                  href={`/cast/${encodeURIComponent(cast.hash)}`}
                  onClick={() => trackEvent('join_cta_clicked', { surface, action: 'trending_cast' })}
                  style={{ display: 'block', padding: '14px 16px', borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: 'inherit', textDecoration: 'none' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    {author.pfp_url
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={author.pfp_url} alt="" width={28} height={28} loading="lazy" style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                      : <div aria-hidden="true" style={{ width: 28, height: 28, borderRadius: '50%', background: 'rgba(255,255,255,0.08)', flexShrink: 0 }} />}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-on-dark, #e4e4e7)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{author.display_name || author.username}</div>
                      {author.username && <div style={{ fontSize: 11, color: 'var(--muted-on-dark, #71717a)' }}>@{author.username}</div>}
                    </div>
                  </div>
                  <p style={{ fontSize: 14, color: 'var(--text-on-dark, #d4d4d8)', lineHeight: 1.55, margin: 0, overflowWrap: 'anywhere' }}>{truncate(cast.text ?? '', 200)}</p>
                  <div style={{ display: 'flex', gap: 14, marginTop: 10, fontSize: 12, color: 'var(--muted-on-dark, #71717a)' }}>
                    <span>❤️ {likes}</span><span>🔁 {recasts}</span><span>💬 {cast.replies?.count ?? 0}</span>
                  </div>
                </Link>
              );
            })}
      </div>
      {showFeedLink && casts !== null && (
        <div style={{ marginTop: 14, textAlign: 'center' }}>
          <Link href="/feed" onClick={() => trackEvent('join_cta_clicked', { surface, action: 'open_feed' })} style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent, #34d399)', textDecoration: 'none' }}>
            See the full feed →
          </Link>
        </div>
      )}
    </section>
  );
}
