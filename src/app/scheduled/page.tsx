"use client";

import { useState, useEffect, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { useFarcasterAuth } from "@/lib/farcaster-auth";
import { useFarcasterWrites } from "@/hooks/useFarcasterWrites";
import { ensureAuthHeaders } from "@/lib/client-auth";
import { describeRecurrence, type CastRecurrence } from "@/lib/cast-recurrence";
import SchedulePicker, {
  buildSchedulePayload,
  deviceTimeZone,
  scheduleDraftFromCast,
  type ScheduleDraft,
} from "@/components/SchedulePicker";

interface ScheduledCast {
  id: string;
  text: string;
  scheduled_time: string;
  status: string;
  embeds: any[];
  channel_id?: string;
  error_message?: string;
  recurrence?: CastRecurrence | null;
  recurrence_end_at?: string | null;
  recurrence_max_count?: number | null;
  occurrence_count?: number | null;
  pause_reason?: string | null;
  signer_expires_at?: string | null;
}

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function repeatLabel(rule: CastRecurrence) {
  const zone = rule.timeZone !== deviceTimeZone() ? ` (${rule.timeZone.replace(/_/g, ' ')} time)` : '';
  return `${describeRecurrence(rule)}${zone}`;
}

function seriesDetail(cast: ScheduledCast) {
  const parts: string[] = [];
  const posted = Number(cast.occurrence_count || 0);
  if (posted > 0) parts.push(`Posted ${posted} time${posted === 1 ? '' : 's'}`);
  if (cast.recurrence_max_count) parts.push(`ends after ${cast.recurrence_max_count} posts`);
  else if (cast.recurrence_end_at) parts.push(`ends ${new Date(new Date(cast.recurrence_end_at).getTime() - 60_000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`);
  const text = parts.join(', ');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

const smallButton = (color: string, border: string, busy: boolean): CSSProperties => ({
  padding: '5px 12px',
  borderRadius: 8,
  border: `1px solid ${border}`,
  background: 'transparent',
  color,
  cursor: busy ? 'not-allowed' : 'pointer',
  fontSize: 13,
  fontWeight: 500,
  opacity: busy ? 0.5 : 1,
});

function formatRelative(iso: string) {
  const date = new Date(iso);
  const now = new Date();
  const diffMs = date.getTime() - now.getTime();
  const diffMins = Math.round(diffMs / 60000);

  if (diffMins < -1) return 'publishing soon…';
  if (diffMins < 0) return 'any moment…';
  if (diffMins < 60) return `in ${diffMins} min${diffMins !== 1 ? 's' : ''}`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `in ${diffHours} hour${diffHours !== 1 ? 's' : ''}`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `in ${diffDays} day${diffDays !== 1 ? 's' : ''}`;
  return `in ${diffDays} days`;
}

export default function ScheduledPage() {
  const router = useRouter();
  const { fid: userFid } = useFarcasterAuth();
  const { submitCast, getPrivateKeyHex } = useFarcasterWrites();

  const [casts, setCasts] = useState<ScheduledCast[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [cancellingAll, setCancellingAll] = useState(false);
  const [cancelError, setCancelError] = useState<Record<string, string>>({});
  const [retrying, setRetrying] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editSchedule, setEditSchedule] = useState<ScheduleDraft | null>(null);

  async function loadCasts(showLoading = false) {
    if (!userFid) return;
    if (showLoading) setLoading(true);
    try {
      const authHeaders = await ensureAuthHeaders('read:all');
      if (!authHeaders) return;
      const res = await fetch(`/api/schedule-cast?fid=${userFid}`, {
        headers: { ...authHeaders },
      });
      const data = await res.json();
      if (data.ok) setCasts(data.scheduled_casts || []);
    } catch {}
    if (showLoading) setLoading(false);
  }

  useEffect(() => {
    if (!userFid) return;
    loadCasts(true);
    const interval = setInterval(() => loadCasts(false), 30_000);
    return () => clearInterval(interval);
  }, [userFid]);

  async function handleCancel(id: string) {
    if (!userFid) return;
    setCancelling(id);
    setCancelError(prev => ({ ...prev, [id]: '' }));
    try {
      const authHeaders = await ensureAuthHeaders('write:casts');
      if (!authHeaders) throw new Error('Your posting session could not be verified. Sign in again.');
      const res = await fetch(`/api/schedule-cast?id=${id}&fid=${userFid}`, {
        method: 'DELETE',
        headers: { ...authHeaders },
      });
      const data = await res.json();
      if (data.ok) {
        setCasts(prev => prev.filter(c => c.id !== id));
      } else {
        setCancelError(prev => ({ ...prev, [id]: data.error || 'Cancel failed' }));
      }
    } catch {
      setCancelError(prev => ({ ...prev, [id]: 'Network error' }));
    } finally {
      setCancelling(null);
    }
  }

  async function handleCancelAllPast() {
    if (!userFid) return;
    setCancellingAll(true);
    try {
      const authHeaders = await ensureAuthHeaders('write:casts');
      if (!authHeaders) return;
      const res = await fetch(`/api/schedule-cast?fid=${userFid}&cancelAll=true`, {
        method: 'DELETE',
        headers: { ...authHeaders },
      });
      const data = await res.json();
      if (data.ok) {
        // Reload to reflect the cancelled casts
        await loadCasts(true);
      }
    } finally {
      setCancellingAll(false);
    }
  }

  async function handleRetry(cast: ScheduledCast) {
    if (!userFid) return;
    setRetrying(cast.id);
    setRetryError(prev => ({ ...prev, [cast.id]: '' }));
    try {
      const embeds = Array.isArray(cast.embeds)
        ? cast.embeds
        : JSON.parse(cast.embeds || '[]');

      const result = await submitCast({
        text: cast.text,
        embeds: embeds.length ? embeds : undefined,
        channelKey: cast.channel_id || undefined,
      });

      // Mark as published in DB
      const authHeaders = await ensureAuthHeaders('write:casts');
      if (!authHeaders) throw new Error('Your posting session could not be verified. Sign in again.');
      const markResponse = await fetch('/api/schedule-cast', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ id: cast.id, fid: userFid, cast_hash: result.castHash }),
      });

      const marked = await markResponse.json().catch(() => ({}));
      if (!markResponse.ok || !marked.ok) {
        throw new Error('Your cast was submitted, but its scheduled entry could not be updated. Check your profile before trying again.');
      }

      setCasts(prev => prev.filter(c => c.id !== cast.id));
    } catch (err: any) {
      setRetryError(prev => ({ ...prev, [cast.id]: err.message || 'Failed to post' }));
    } finally {
      setRetrying(null);
    }
  }

  async function patchCast(cast: ScheduledCast, payload: Record<string, unknown>, withKey = false) {
    if (!userFid) return;
    setBusy(cast.id);
    setActionError(prev => ({ ...prev, [cast.id]: '' }));
    try {
      const authHeaders = await ensureAuthHeaders('write:casts');
      if (!authHeaders) throw new Error('Your posting session could not be verified. Sign in again.');
      const headers: Record<string, string> = { 'Content-Type': 'application/json', ...authHeaders };
      if (withKey) {
        const key = getPrivateKeyHex();
        if (!key) throw new Error('Turn on posting in Homiehouse first (Enable Posting), then try again.');
        headers['x-signer-key'] = key;
      }
      const res = await fetch('/api/schedule-cast', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ id: cast.id, fid: userFid, ...payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'That did not work. Try again.');
      setCasts(prev => prev.map(c => (c.id === cast.id ? { ...c, ...data.scheduled_cast } : c)));
      return true;
    } catch (err: any) {
      setActionError(prev => ({ ...prev, [cast.id]: err.message || 'That did not work. Try again.' }));
      return false;
    } finally {
      setBusy(null);
    }
  }

  function startEdit(cast: ScheduledCast) {
    setEditing(cast.id);
    setEditText(cast.text);
    setEditSchedule(scheduleDraftFromCast(cast));
    setActionError(prev => ({ ...prev, [cast.id]: '' }));
  }

  async function saveEdit(cast: ScheduledCast) {
    if (!editSchedule) return;
    const payload = buildSchedulePayload(editSchedule, new Date(), { allowPastStartForRepeats: true });
    if ('error' in payload) {
      setActionError(prev => ({ ...prev, [cast.id]: payload.error }));
      return;
    }
    const ok = await patchCast(cast, {
      action: 'edit',
      text: editText,
      scheduled_time: payload.scheduled_time,
      timeZone: payload.timeZone,
      recurrence: payload.recurrence ?? null,
    });
    if (ok) {
      setEditing(null);
      setEditSchedule(null);
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-dark)', color: 'var(--text-on-dark)' }}>
      <header style={{ borderBottom: '1px solid var(--border)', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button
          onClick={() => router.back()}
          style={{ background: 'none', border: 'none', color: 'var(--muted-on-dark)', cursor: 'pointer', padding: 4, display: 'flex' }}
        >
          <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <h1 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Scheduled Casts</h1>
        {userFid && casts.some(c => !c.recurrence && new Date(c.scheduled_time) <= new Date()) && (
          <button
            onClick={handleCancelAllPast}
            disabled={cancellingAll}
            style={{
              marginLeft: 'auto', padding: '7px 14px', borderRadius: 8, fontSize: 13, fontWeight: 600,
              border: '1px solid rgba(239,68,68,0.5)', background: 'rgba(239,68,68,0.12)',
              color: '#fca5a5', cursor: cancellingAll ? 'not-allowed' : 'pointer',
              opacity: cancellingAll ? 0.6 : 1,
            }}
          >
            {cancellingAll ? 'Cancelling…' : '🗑 Cancel all past'}
          </button>
        )}
      </header>

      <main style={{ maxWidth: 640, margin: '0 auto', padding: '20px 16px 100px' }}>
        {!userFid ? (
          <p style={{ textAlign: 'center', color: 'var(--muted-on-dark)', marginTop: 60 }}>Sign in to view scheduled casts.</p>
        ) : loading ? (
          <p style={{ textAlign: 'center', color: 'var(--muted-on-dark)', marginTop: 60 }}>Loading…</p>
        ) : casts.length === 0 ? (
          <div style={{ textAlign: 'center', marginTop: 60 }}>
            <div style={{ fontSize: 40, marginBottom: 16 }}>📅</div>
            <p style={{ color: 'var(--muted-on-dark)', fontSize: 15 }}>No scheduled casts</p>
            <button
              onClick={() => router.push('/compose')}
              style={{
                marginTop: 20,
                padding: '10px 24px',
                background: 'linear-gradient(180deg, #334155 0%, #1e293b 100%)',
                color: '#e2e8f0',
                border: '1px solid #475569',
                borderRadius: 10,
                cursor: 'pointer',
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              Compose a cast
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {casts.map(cast => (
              <div
                key={cast.id}
                style={{
                  background: 'var(--surface)',
                  border: `1px solid ${cast.status === 'failed' ? 'rgba(239,68,68,0.4)' : cast.status === 'paused' ? 'rgba(251,191,36,0.4)' : 'var(--border)'}`,
                  borderRadius: 12,
                  padding: 16,
                }}
              >
                {editing === cast.id && editSchedule ? (
                  <div>
                    <textarea
                      value={editText}
                      onChange={e => setEditText(e.target.value)}
                      rows={4}
                      aria-label="Cast text"
                      style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', background: 'var(--bg-dark)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text-on-dark)', fontSize: 15, fontFamily: 'inherit', resize: 'vertical' }}
                    />
                    <SchedulePicker value={editSchedule} onChange={setEditSchedule} showListLink={false} />
                    {actionError[cast.id] && (
                      <p style={{ margin: '8px 0 0', fontSize: 12, color: '#f87171' }}>{actionError[cast.id]}</p>
                    )}
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
                      <button onClick={() => { setEditing(null); setEditSchedule(null); }} style={smallButton('var(--muted-on-dark)', 'var(--border)', false)}>
                        Close
                      </button>
                      <button onClick={() => saveEdit(cast)} disabled={busy === cast.id || !editText.trim()} style={smallButton('#a5b4fc', 'rgba(99,102,241,0.5)', busy === cast.id)}>
                        {busy === cast.id ? 'Saving…' : 'Save'}
                      </button>
                    </div>
                  </div>
                ) : (
                <>
                <p style={{ margin: '0 0 10px', fontSize: 15, lineHeight: 1.5, color: 'var(--text-on-dark)', whiteSpace: 'pre-wrap' }}>
                  {cast.text}
                </p>

                {cast.recurrence && (
                  <div style={{ fontSize: 13, color: 'var(--text-on-dark)', marginBottom: 6 }}>
                    🔁 {repeatLabel(cast.recurrence)}
                    {seriesDetail(cast) && (
                      <span style={{ color: 'var(--muted-on-dark)' }}> · {seriesDetail(cast)}</span>
                    )}
                  </div>
                )}

                {cast.channel_id && (
                  <div style={{ fontSize: 12, color: 'var(--muted-on-dark)', marginBottom: 8 }}>
                    /{cast.channel_id}
                  </div>
                )}

                {cast.embeds?.length > 0 && (
                  <div style={{ fontSize: 12, color: 'var(--muted-on-dark)', marginBottom: 8 }}>
                    {cast.embeds.length} attachment{cast.embeds.length !== 1 ? 's' : ''}
                  </div>
                )}

                {cast.recurrence && cast.status === 'pending' && cast.signer_expires_at && (
                  <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--muted-on-dark)' }}>
                    Your posting key expires {formatWhen(cast.signer_expires_at)}. This will pause then, and you can resume it with your renewed key.
                  </p>
                )}
                {cast.recurrence && cast.status === 'pending' && cast.error_message && (
                  <p style={{ margin: '0 0 8px', fontSize: 12, color: '#fbbf24' }}>{cast.error_message}</p>
                )}

                {retryError[cast.id] && (
                  <p style={{ margin: '0 0 8px', fontSize: 12, color: '#f87171' }}>{retryError[cast.id]}</p>
                )}
                {cancelError[cast.id] && (
                  <p style={{ margin: '0 0 8px', fontSize: 12, color: '#f87171' }}>Cancel failed: {cancelError[cast.id]}</p>
                )}
                {actionError[cast.id] && (
                  <p style={{ margin: '0 0 8px', fontSize: 12, color: '#f87171' }}>{actionError[cast.id]}</p>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ fontSize: 13, flex: 1, minWidth: 0 }}>
                    {cast.status === 'failed' ? (
                      <span style={{ color: '#f87171' }}>
                        Failed{cast.error_message ? `: ${cast.error_message}` : ''}
                      </span>
                    ) : cast.status === 'paused' ? (
                      <span style={{ color: '#fbbf24' }}>
                        Paused{cast.error_message ? `: ${cast.error_message}` : ''}
                      </span>
                    ) : (
                      <span style={{ color: 'var(--muted-on-dark)' }}>
                        {cast.recurrence ? 'Next: ' : ''}{formatWhen(cast.scheduled_time)}
                        <span style={{ opacity: 0.6, marginLeft: 6 }}>({formatRelative(cast.scheduled_time)})</span>
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                    {cast.status === 'failed' && !cast.recurrence && (
                      <button
                        onClick={() => handleRetry(cast)}
                        disabled={retrying === cast.id}
                        style={smallButton('#a5b4fc', 'rgba(99,102,241,0.5)', retrying === cast.id)}
                      >
                        {retrying === cast.id ? 'Posting…' : 'Post now'}
                      </button>
                    )}

                    {cast.status === 'paused' && (
                      <button
                        onClick={() => patchCast(cast, { action: 'resume' }, true)}
                        disabled={busy === cast.id}
                        style={smallButton('#a5b4fc', 'rgba(99,102,241,0.5)', busy === cast.id)}
                      >
                        {busy === cast.id ? '…' : 'Resume'}
                      </button>
                    )}

                    {(cast.status === 'pending' || cast.status === 'paused') && (
                      <button
                        onClick={() => startEdit(cast)}
                        disabled={busy === cast.id}
                        style={smallButton('var(--text-on-dark)', 'var(--border)', busy === cast.id)}
                      >
                        Edit
                      </button>
                    )}

                    {cast.recurrence && cast.status === 'pending' && (
                      <button
                        onClick={() => patchCast(cast, { action: 'pause' })}
                        disabled={busy === cast.id}
                        style={smallButton('#fbbf24', 'rgba(251,191,36,0.4)', busy === cast.id)}
                      >
                        {busy === cast.id ? '…' : 'Pause'}
                      </button>
                    )}

                    <button
                      onClick={() => handleCancel(cast.id)}
                      disabled={cancelling === cast.id}
                      style={smallButton('#f87171', 'rgba(239,68,68,0.4)', cancelling === cast.id)}
                    >
                      {cancelling === cast.id ? '…' : cast.status === 'failed' || cast.status === 'paused' ? 'Delete' : cast.recurrence ? 'Stop repeating' : 'Cancel'}
                    </button>
                  </div>
                </div>
                </>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
