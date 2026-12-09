import type { FarcasterAuthHeaders } from './client-auth';

/**
 * Catalog course progress kept on this device, so the Learn hub can show
 * "your progress" with no sign-in. Signed-in learners also sync completions
 * to /api/learning-progress/courses; `mergeCompletions` combines both.
 */

export interface CourseCompletion {
  score: number;
  total: number;
  /** ISO time of the best attempt. */
  at: string;
}

export type CompletionMap = Record<string, CourseCompletion>;

const DONE_KEY = 'hh_course_done';
const LAST_KEY = 'hh_course_last';
const POSITION_PREFIX = 'hh_course_position:';
/** Fired on window when progress changes, so open panels refresh. */
export const COURSE_PROGRESS_EVENT = 'hh:course-progress';

type Store = Pick<Storage, 'getItem' | 'setItem'> & { length?: number; key?: (i: number) => string | null };

function storage(): Store | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function parseCompletions(raw: string | null): CompletionMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: CompletionMap = {};
    for (const [id, value] of Object.entries(parsed)) {
      const v = value as Partial<CourseCompletion>;
      if (typeof v?.score === 'number' && typeof v?.total === 'number' && typeof v?.at === 'string') {
        out[id] = { score: v.score, total: v.total, at: v.at };
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** Keep the better score per course; ties keep the earlier date. */
export function mergeCompletions(...maps: CompletionMap[]): CompletionMap {
  const out: CompletionMap = {};
  for (const map of maps) {
    for (const [id, entry] of Object.entries(map)) {
      const prev = out[id];
      const better = !prev
        || entry.score / Math.max(entry.total, 1) > prev.score / Math.max(prev.total, 1);
      if (better) out[id] = entry;
    }
  }
  return out;
}

export function readCompletions(store: Store | null = storage()): CompletionMap {
  return parseCompletions(store?.getItem(DONE_KEY) ?? null);
}

export function recordCompletion(
  courseId: string,
  score: number,
  total: number,
  store: Store | null = storage(),
  now = new Date(),
): CompletionMap {
  if (!store) return {};
  const merged = mergeCompletions(readCompletions(store), {
    [courseId]: { score, total, at: now.toISOString() },
  });
  try {
    store.setItem(DONE_KEY, JSON.stringify(merged));
    store.setItem(LAST_KEY, courseId);
  } catch {
    /* storage full or blocked */
  }
  notify();
  return merged;
}

/** Remember the course someone was last in, for "pick up where you left off". */
export function recordCourseOpened(courseId: string, store: Store | null = storage()): void {
  try {
    store?.setItem(LAST_KEY, courseId);
  } catch {
    /* ignore */
  }
}

/** Card position saved by the deck, or 0. */
export function coursePosition(courseId: string, store: Store | null = storage()): number {
  const n = Number(store?.getItem(`${POSITION_PREFIX}${courseId}`));
  return Number.isInteger(n) && n > 0 ? n : 0;
}

export function lastCourseId(store: Store | null = storage()): string | null {
  return store?.getItem(LAST_KEY) ?? null;
}

function notify() {
  try {
    window.dispatchEvent(new Event(COURSE_PROGRESS_EVENT));
  } catch {
    /* not in a browser */
  }
}

export interface ProgressSummary {
  doneCount: number;
  total: number;
  /** A started, unfinished course to resume, if any. */
  resumeId?: string;
  /** What to suggest next when nothing is in progress. */
  nextId?: string;
}

/**
 * Pure summary for the progress panel. `orderedIds` is the order to suggest
 * courses in (start-here first, then new, then the rest).
 */
export function summarizeProgress(
  orderedIds: string[],
  done: CompletionMap,
  lastId: string | null,
  positionOf: (id: string) => number,
): ProgressSummary {
  const doneCount = orderedIds.filter(id => done[id]).length;
  const resumable = (id: string) => !done[id] && positionOf(id) > 0;
  const resumeId = lastId && orderedIds.includes(lastId) && resumable(lastId)
    ? lastId
    : orderedIds.find(resumable);
  const nextId = orderedIds.find(id => !done[id] && id !== resumeId);
  return { doneCount, total: orderedIds.length, resumeId, nextId };
}

export interface SyncedProgress {
  completions: CompletionMap;
  streak?: { currentStreak: number; longestStreak: number; freezeAvailable: boolean };
}

/**
 * Send a finished course to the server for a signed-in learner. Resolves to
 * the synced progress, or null when signed out or offline.
 */
export async function syncCourseCompletion(
  courseId: string,
  score: number,
  total: number,
  authHeaders: FarcasterAuthHeaders | null,
): Promise<SyncedProgress | null> {
  if (!authHeaders) return null;
  try {
    const res = await fetch('/api/learning-progress/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ courseId, score, total }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return { completions: parseCompletions(JSON.stringify(data.completions ?? {})), streak: data.streak };
  } catch {
    return null;
  }
}

export async function fetchSyncedProgress(
  fid: number,
  authHeaders: FarcasterAuthHeaders | null,
): Promise<SyncedProgress | null> {
  if (!authHeaders) return null;
  try {
    const res = await fetch(`/api/learning-progress/courses?fid=${fid}`, { headers: { ...authHeaders } });
    if (!res.ok) return null;
    const data = await res.json();
    return { completions: parseCompletions(JSON.stringify(data.completions ?? {})), streak: data.streak };
  } catch {
    return null;
  }
}
