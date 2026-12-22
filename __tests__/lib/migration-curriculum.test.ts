import { FARCASTER_EXPORT_COURSE_ID, MIGRATION_CURRICULUM } from '@/lib/migration-curriculum';
import { NEW_COURSE_IDS, catalogSection, getCuratedLesson, nextCuratedLesson } from '@/lib/curated-curriculum';
import { matchCourse } from '@/lib/course-match';

describe('Farcaster export course', () => {
  const lesson = getCuratedLesson(FARCASTER_EXPORT_COURSE_ID)!;

  it('is a complete course in the catalog, marked new', () => {
    expect(MIGRATION_CURRICULUM).toContain(lesson);
    expect(NEW_COURSE_IDS.has(FARCASTER_EXPORT_COURSE_ID)).toBe(true);
    expect(lesson.concepts).toHaveLength(3);
    expect(lesson.quickActions).toHaveLength(3);
    for (const q of lesson.quiz) {
      expect(q.options).toHaveLength(4);
      expect(q.options[q.correctIndex]).toBeTruthy();
    }
    for (const source of lesson.sources) expect(source.url).toMatch(/^https:\/\//);
    for (const related of lesson.relatedLessons ?? []) expect(getCuratedLesson(related)).toBeDefined();
    expect(nextCuratedLesson(FARCASTER_EXPORT_COURSE_ID)).toBeDefined();
  });

  it('sits on the decentralized social shelf', () => {
    expect(catalogSection(lesson.module.tags)).toBe('frontier');
  });

  it('never tells people to paste a recovery phrase anywhere', () => {
    const text = JSON.stringify(lesson).toLowerCase();
    expect(text).toContain('never paste the phrase');
    expect(text).not.toMatch(/paste (your|the) (recovery )?phrase (here|into homiehouse)/);
  });

  it('answers migration questions with this course', () => {
    expect(matchCourse('how do I export my farcaster account?')).toBe(FARCASTER_EXPORT_COURSE_ID);
    expect(matchCourse('moving from farcaster to hypersnap, where do I start?')).toBe(FARCASTER_EXPORT_COURSE_ID);
    expect(matchCourse('where is my farcaster recovery phrase?')).toBe(FARCASTER_EXPORT_COURSE_ID);
    expect(matchCourse('what is hypersnap and how is it different from snapchain?')).toBe('who-keeps-your-casts');
    expect(matchCourse('how do I protect my seed phrase?')).toBe('wallet-basics');
  });
});
