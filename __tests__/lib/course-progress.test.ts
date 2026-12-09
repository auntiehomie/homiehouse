import {
  mergeCompletions,
  parseCompletions,
  readCompletions,
  recordCompletion,
  summarizeProgress,
} from '@/lib/course-progress';
import { milestoneFor } from '@/components/learning/ProgressPanel';

function memoryStore() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe('course progress', () => {
  it('keeps the best score when a course is retaken', () => {
    const store = memoryStore();
    recordCompletion('wallet-basics', 3, 3, store, new Date('2026-12-01T00:00:00Z'));
    recordCompletion('wallet-basics', 1, 3, store, new Date('2026-12-02T00:00:00Z'));
    expect(readCompletions(store)['wallet-basics']).toEqual({ score: 3, total: 3, at: '2026-12-01T00:00:00.000Z' });
    expect(store.getItem('hh_course_last')).toBe('wallet-basics');
  });

  it('ignores malformed stored progress', () => {
    expect(parseCompletions('not json')).toEqual({});
    expect(parseCompletions('{"a":{"score":"x"}}')).toEqual({});
  });

  it('merges device and server progress', () => {
    const merged = mergeCompletions(
      { a: { score: 1, total: 3, at: 't1' } },
      { a: { score: 2, total: 3, at: 't2' }, b: { score: 3, total: 3, at: 't3' } },
    );
    expect(Object.keys(merged).sort()).toEqual(['a', 'b']);
    expect(merged.a.score).toBe(2);
  });

  it('resumes the last open course, otherwise suggests the next undone one', () => {
    const order = ['start', 'new', 'old'];
    const done = { start: { score: 3, total: 3, at: 't' } };
    const positions: Record<string, number> = { old: 4, new: 2 };
    expect(summarizeProgress(order, done, 'old', id => positions[id] ?? 0)).toEqual({ doneCount: 1, total: 3, resumeId: 'old', nextId: 'new' });
    expect(summarizeProgress(order, done, null, () => 0)).toEqual({ doneCount: 1, total: 3, resumeId: undefined, nextId: 'new' });
  });
});

describe('milestones', () => {
  it('names the current milestone and the next one', () => {
    expect(milestoneFor(0, 15)).toEqual({ current: undefined, next: { label: 'First course', remaining: 1 } });
    expect(milestoneFor(4, 15)).toEqual({ current: 'Curious', next: { label: 'Committed', remaining: 1 } });
    expect(milestoneFor(15, 15)).toEqual({ current: 'Completionist', next: undefined });
  });
});
