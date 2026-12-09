'use client';

import Link from 'next/link';
import { milestoneFor } from './ProgressPanel';
import { useCourseProgress } from './useCourseProgress';

/**
 * Top of a finished course's last card: the result, how far the learner is
 * through the free catalog, and the milestone this course unlocked.
 */
export default function CourseCompleteBanner({
  courseId,
  freeCourseIds,
}: {
  courseId: string;
  freeCourseIds: string[];
}) {
  const progress = useCourseProgress();
  const result = progress.done[courseId];
  if (!progress.ready || !result) return null;

  const done = freeCourseIds.filter(id => progress.done[id]).length;
  const total = freeCourseIds.length;
  const before = milestoneFor(done - 1, total).current;
  const now = milestoneFor(done, total);
  const unlocked = now.current && now.current !== before ? now.current : undefined;
  const streak = progress.streak?.currentStreak ?? 0;

  return (
    <div className="rounded-xl border border-[color-mix(in_srgb,var(--accent)_45%,var(--border))] bg-[color-mix(in_srgb,var(--accent)_10%,var(--surface))] p-4">
      <p className="m-0 text-xs font-bold uppercase tracking-[0.12em] text-[var(--accent)]">🎉 Course complete</p>
      <p className="m-0 mt-1 text-lg font-bold text-[var(--text-on-dark)]">
        Best score {result.score}/{result.total}
        {unlocked && <> · 🏅 {unlocked} unlocked</>}
      </p>
      <div
        role="progressbar"
        aria-label="Free courses finished"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        className="mt-3 h-2 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--border)_70%,transparent)]"
      >
        <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
      </div>
      <p className="m-0 mt-2 text-sm text-[var(--muted-on-dark)]">
        {done} of {total} free courses
        {now.next ? ` · ${now.next.remaining} more to ${now.next.label}` : ' · every free course done'}
        {streak > 0 ? ` · 🔥 ${streak}-day streak` : ''}
      </p>
      {!progress.fid && (
        <p className="m-0 mt-2 text-xs text-[var(--muted-on-dark)]">
          Progress is saved on this device. <Link href="/onboarding" className="text-[var(--accent)]">Sign in</Link> to keep it everywhere and build a streak.
        </p>
      )}
    </div>
  );
}
