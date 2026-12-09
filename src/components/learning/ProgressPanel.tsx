'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import DailyChallengeClient from '@/app/_page-clients/DailyChallengeClient';
import { trackEvent } from '@/lib/analytics-events';
import { getAuthHeaders } from '@/lib/client-auth';
import { coursePosition, summarizeProgress } from '@/lib/course-progress';
import type { CourseProgressState } from './useCourseProgress';

export interface PanelCourse {
  id: string;
  title: string;
  estimatedMinutes: number;
}

/** Course counts that unlock the next milestone label. */
export const MILESTONES: Array<{ at: number; label: string }> = [
  { at: 1, label: 'First course' },
  { at: 3, label: 'Curious' },
  { at: 5, label: 'Committed' },
  { at: 10, label: 'Scholar' },
];

export function milestoneFor(done: number, total: number): { current?: string; next?: { label: string; remaining: number } } {
  const all = [...MILESTONES.filter(m => m.at < total), { at: total, label: 'Completionist' }];
  const reached = all.filter(m => done >= m.at);
  const upcoming = all.find(m => done < m.at);
  return {
    current: reached.at(-1)?.label,
    next: upcoming ? { label: upcoming.label, remaining: upcoming.at - done } : undefined,
  };
}

function useHh2Earned(fid: number | null): number | null {
  const [earned, setEarned] = useState<number | null>(null);
  useEffect(() => {
    const headers = getAuthHeaders();
    if (!fid || !headers) return;
    let cancelled = false;
    fetch(`/api/claim-hh2?fid=${fid}`, { headers: { ...headers } })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (cancelled || !d?.ok) return;
        setEarned((Number(d.totalClaimed) || 0) + (Number(d.claimable) || 0));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [fid]);
  return earned;
}

/**
 * "Your progress" at the top of the catalog: courses finished, streak, HH2,
 * the course to pick up next, and today's challenge. Signed-out learners
 * with no progress see nothing here; the Start Here card covers them.
 */
export default function ProgressPanel({
  courses,
  progress,
}: {
  /** Free catalog courses in suggestion order. */
  courses: PanelCourse[];
  progress: CourseProgressState;
}) {
  const earned = useHh2Earned(progress.fid);
  const ids = courses.map(c => c.id);
  const summary = summarizeProgress(ids, progress.done, progress.lastId, id => coursePosition(id));
  const hasActivity = summary.doneCount > 0 || !!summary.resumeId;
  if (!progress.ready || (!hasActivity && !progress.fid)) return null;

  const byId = new Map(courses.map(c => [c.id, c]));
  const focus = summary.resumeId ? byId.get(summary.resumeId) : summary.nextId ? byId.get(summary.nextId) : undefined;
  const percent = summary.total ? Math.round((summary.doneCount / summary.total) * 100) : 0;
  const milestone = milestoneFor(summary.doneCount, summary.total);
  const streak = progress.streak?.currentStreak ?? 0;

  return (
    <section aria-labelledby="your-progress-heading" className="mt-6 max-w-3xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="your-progress-heading" className="text-xl font-bold text-[var(--text-on-dark)]">Your progress</h2>
        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          {streak > 0 && (
            <span className="rounded-full border border-[rgba(251,146,60,0.35)] bg-[rgba(251,146,60,0.12)] px-3 py-1 text-[#fb923c]">
              🔥 {streak}-day streak
            </span>
          )}
          {earned !== null && earned > 0 && (
            <Link href="/hh2" className="rounded-full border border-[rgba(251,191,36,0.3)] bg-[rgba(251,191,36,0.12)] px-3 py-1 text-[#fbbf24] no-underline">
              {earned.toLocaleString()} HH2 earned
            </Link>
          )}
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="font-semibold text-[var(--text-on-dark)]">
            {summary.doneCount} of {summary.total} free courses
          </span>
          {milestone.current && <span className="text-[var(--accent)]">🏅 {milestone.current}</span>}
        </div>
        <div
          role="progressbar"
          aria-label="Free courses finished"
          aria-valuemin={0}
          aria-valuemax={summary.total}
          aria-valuenow={summary.doneCount}
          className="mt-2 h-2.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--border)_70%,transparent)]"
        >
          <div className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-500" style={{ width: `${percent}%` }} />
        </div>
        {milestone.next && (
          <p className="mt-2 text-xs text-[var(--muted-on-dark)]">
            {milestone.next.remaining} more to reach <strong className="text-[var(--text-on-dark)]">{milestone.next.label}</strong>
          </p>
        )}
      </div>

      {focus && (
        <Link
          href={`/learn/library/${focus.id}`}
          onClick={() => trackEvent('join_cta_clicked', { surface: 'learn', action: summary.resumeId ? 'resume_course' : 'next_course' })}
          className="mt-4 block rounded-xl border border-[color-mix(in_srgb,var(--accent)_45%,var(--border))] bg-[color-mix(in_srgb,var(--accent)_10%,var(--surface))] px-4 py-3 no-underline"
        >
          <span className="block text-xs font-bold uppercase tracking-[0.12em] text-[var(--accent)]">
            {summary.resumeId ? 'Pick up where you left off' : 'Up next'} · {focus.estimatedMinutes} min
          </span>
          <span className="mt-1 block font-semibold text-[var(--text-on-dark)]">{focus.title} →</span>
        </Link>
      )}
      {!focus && summary.total > 0 && (
        <p className="mt-4 text-sm text-[var(--text-on-dark)]">You’ve finished every free course. New ones land here first.</p>
      )}

      <div className="mt-4 [&>div]:!mb-0">
        <DailyChallengeClient />
      </div>
    </section>
  );
}
