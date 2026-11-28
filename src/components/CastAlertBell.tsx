'use client';
import { useEffect, useState } from 'react';
import { ensureAuthHeaders } from '@/lib/client-auth';

/** Profile 🔔: get a push when this person casts (top-level casts only). */
export default function CastAlertBell({ viewerFid, targetFid, name }: { viewerFid: number; targetFid: number; name: string }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState('');

  useEffect(() => {
    let cancelled = false;
    setEnabled(null); setHint('');
    (async () => {
      try {
        const headers = await ensureAuthHeaders('read:all');
        if (!headers) return;
        const response = await fetch(`/api/push/cast-alerts?target=${targetFid}`, { headers: { ...headers }, cache: 'no-store' });
        const data = await response.json().catch(() => null);
        if (!cancelled && response.ok) setEnabled(!!data?.enabled);
      } catch { /* leave the bell in its unknown state */ }
    })();
    return () => { cancelled = true; };
  }, [targetFid]);

  useEffect(() => {
    if (!hint) return;
    const timer = setTimeout(() => setHint(''), 4000);
    return () => clearTimeout(timer);
  }, [hint]);

  async function toggle() {
    if (busy) return;
    setBusy(true); setHint('');
    const next = !enabled;
    try {
      const headers = await ensureAuthHeaders('write:profile');
      if (!headers) throw new Error('Sign in again to change alerts.');
      const response = await fetch('/api/push/cast-alerts', {
        method: next ? 'POST' : 'DELETE',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify({ targetFid }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || 'Could not change alerts. Please retry.');
      setEnabled(next);
      const deviceOn = localStorage.getItem(`hh_push_enabled:${viewerFid}`) === 'true';
      setHint(next
        ? deviceOn ? `You'll get a notification when ${name} casts.` : `Saved. Turn on device notifications in Alerts to receive them.`
        : `Alerts for ${name} are off.`);
    } catch (error) {
      setHint(error instanceof Error ? error.message : 'Could not change alerts.');
    } finally { setBusy(false); }
  }

  const label = enabled ? `Turn off notifications for ${name}'s casts` : `Notify me when ${name} casts`;
  return (
    <div style={{ position: 'relative', flexShrink: 0, marginTop: '0.35rem' }}>
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy || enabled === null}
        aria-pressed={!!enabled}
        aria-label={label}
        title={label}
        style={{
          width: 38, height: 38, borderRadius: 19,
          border: '1.5px solid color-mix(in srgb, var(--text-on-dark) 35%, var(--surface))',
          background: enabled ? 'var(--btn-primary-bg)' : 'var(--surface)',
          color: enabled ? 'var(--btn-primary-color)' : 'var(--text-on-dark)',
          fontSize: '1rem', lineHeight: 1,
          cursor: busy || enabled === null ? 'not-allowed' : 'pointer',
          opacity: busy || enabled === null ? 0.6 : 1,
        }}
      >
        <span aria-hidden="true">{enabled ? '🔔' : '🔕'}</span>
      </button>
      {hint && (
        <p role="status" style={{ position: 'absolute', right: 0, top: 44, width: 220, margin: 0, padding: '6px 10px', fontSize: 12, borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)', zIndex: 5 }}>
          {hint}
        </p>
      )}
    </div>
  );
}
