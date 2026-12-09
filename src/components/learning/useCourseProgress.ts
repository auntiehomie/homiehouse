'use client';

import { useEffect, useState } from 'react';
import { getAuthHeaders, getStoredFid } from '@/lib/client-auth';
import { useFarcasterAuth } from '@/lib/farcaster-auth';
import {
  COURSE_PROGRESS_EVENT,
  type CompletionMap,
  type SyncedProgress,
  fetchSyncedProgress,
  lastCourseId,
  mergeCompletions,
  readCompletions,
} from '@/lib/course-progress';

export interface CourseProgressState {
  done: CompletionMap;
  lastId: string | null;
  streak: SyncedProgress['streak'] | null;
  fid: number | null;
  /** False until this device's progress has been read (avoids a flash of empty state). */
  ready: boolean;
}

/** Catalog progress from this device, merged with the server copy when signed in. */
export function useCourseProgress(): CourseProgressState {
  const { fid: authFid } = useFarcasterAuth();
  const fid = authFid ?? getStoredFid();
  const [state, setState] = useState<CourseProgressState>({ done: {}, lastId: null, streak: null, fid: null, ready: false });

  useEffect(() => {
    const refresh = () => setState(prev => ({
      ...prev,
      done: mergeCompletions(prev.done, readCompletions()),
      lastId: lastCourseId(),
      fid,
      ready: true,
    }));
    refresh();
    window.addEventListener(COURSE_PROGRESS_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(COURSE_PROGRESS_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [fid]);

  useEffect(() => {
    if (!fid) return;
    let cancelled = false;
    fetchSyncedProgress(fid, getAuthHeaders()).then(synced => {
      if (cancelled || !synced) return;
      setState(prev => ({
        ...prev,
        done: mergeCompletions(prev.done, synced.completions),
        streak: synced.streak ?? prev.streak,
      }));
    });
    return () => { cancelled = true; };
  }, [fid]);

  return state;
}
