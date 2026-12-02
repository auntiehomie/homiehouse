'use client';

import Link from 'next/link';
import { useState } from 'react';
import { muteAccount, unmuteAccount, useMutedAccounts, type MuteTarget } from '@/lib/client-mutes';

function formatDate(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Settings → Muted accounts: review and unmute. Unmute can be undone right away. */
export default function MutedAccountsPanel({ hideTitle }: { hideTitle?: boolean }) {
  const { accounts, loaded, syncError, viewerFid } = useMutedAccounts();
  const [undo, setUndo] = useState<MuteTarget | null>(null);

  const unmute = (account: MuteTarget) => {
    setUndo(account);
    void unmuteAccount(account.fid);
  };

  return (
    <div>
      {!hideTitle && <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 6, color: 'var(--text-on-dark)' }}>Muted accounts</div>}
      <p style={{ fontSize: 12, color: 'var(--muted-on-dark)', margin: '0 0 14px', lineHeight: 1.5 }}>
        Casts and replies from muted accounts are hidden from your feeds. They aren&apos;t notified.
        {viewerFid ? ' Mutes are saved to your account and apply on every device.' : ' Sign in to keep mutes across devices.'}
      </p>

      {undo && (
        <div role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 12px', marginBottom: 12, borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--border)', fontSize: 13 }}>
          <span>Unmuted {undo.username ? `@${undo.username}` : undo.displayName || `FID ${undo.fid}`}</span>
          <button type="button" onClick={() => { void muteAccount(undo); setUndo(null); }} style={{ background: 'none', border: 'none', color: 'var(--accent)', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>
            Undo
          </button>
        </div>
      )}

      {syncError && <p role="status" style={{ fontSize: 12, color: 'var(--muted-on-dark)', margin: '0 0 12px' }}>{syncError}</p>}

      {!loaded && accounts.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--muted-on-dark)' }}>Loading muted accounts…</p>
      ) : accounts.length === 0 ? (
        <div style={{ padding: '24px 16px', textAlign: 'center', borderRadius: 12, background: 'var(--surface)', border: '1px solid var(--border)', fontSize: 13, color: 'var(--muted-on-dark)', lineHeight: 1.5 }}>
          You haven&apos;t muted anyone. To mute someone, open the ••• menu on one of their casts.
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
          {accounts.map((account, i) => {
            const name = account.displayName || (account.username ? `@${account.username}` : `FID ${account.fid}`);
            return (
              <li key={account.fid} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '10px 14px', borderTop: i ? '1px solid var(--border)' : 'none' }}>
                <Link href={`/profile?fid=${account.fid}`} style={{ display: 'flex', alignItems: 'center', gap: 11, flex: 1, minWidth: 0, color: 'inherit', textDecoration: 'none' }}>
                  {account.pfpUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={account.pfpUrl} alt="" width={36} height={36} style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                    : <div aria-hidden="true" style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--bg-dark)', flexShrink: 0 }} />}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-on-dark)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted-on-dark)' }}>
                      {account.username && account.displayName ? `@${account.username} · ` : ''}Muted {formatDate(account.mutedAt)}
                    </div>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => unmute(account)}
                  aria-label={`Unmute ${name}`}
                  style={{ flexShrink: 0, minHeight: 36, padding: '0 14px', borderRadius: 999, border: '1px solid var(--border)', background: 'var(--bg-dark)', color: 'var(--text-on-dark)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
                >
                  Unmute
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
