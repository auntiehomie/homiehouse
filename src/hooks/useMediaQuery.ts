'use client';

import { useSyncExternalStore } from 'react';

/**
 * True while the media query matches. False during server rendering and the
 * first client render, so layouts start in their phone form (the app is
 * phone-first) and widen once the browser confirms the space.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {};
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => (typeof window !== 'undefined' && !!window.matchMedia ? window.matchMedia(query).matches : false),
    () => false,
  );
}

/** Wide desktop: room for a right-hand column next to a readable main column. */
export const WIDE_DESKTOP_QUERY = '(min-width: 1280px)';
