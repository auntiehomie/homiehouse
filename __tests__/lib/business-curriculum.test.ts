import { BUSINESS_CURRICULUM, SECOND_BRAIN_COURSE_ID } from '@/lib/business-curriculum';
import { NEW_COURSE_IDS, catalogSection, getCuratedLesson, nextCuratedLesson } from '@/lib/curated-curriculum';
import { matchCourse } from '@/lib/course-match';

describe('Second brain course (digital-first business track)', () => {
  const lesson = getCuratedLesson(SECOND_BRAIN_COURSE_ID)!;

  it('is a complete course in the catalog, marked new', () => {
    expect(BUSINESS_CURRICULUM).toContain(lesson);
    expect(NEW_COURSE_IDS.has(SECOND_BRAIN_COURSE_ID)).toBe(true);
    expect(lesson.module.difficulty).toBe('beginner');
    expect(lesson.concepts).toHaveLength(3);
    expect(lesson.quickActions).toHaveLength(3);
    for (const q of lesson.quiz) {
      expect(q.options).toHaveLength(4);
      expect(q.options[q.correctIndex]).toBeTruthy();
    }
    for (const source of lesson.sources) expect(source.url).toMatch(/^https:\/\//);
    for (const related of lesson.relatedLessons ?? []) expect(getCuratedLesson(related)).toBeDefined();
    expect(nextCuratedLesson(SECOND_BRAIN_COURSE_ID)).toBeDefined();
  });

  it('builds on the creator and AI basics courses', () => {
    expect(lesson.relatedLessons).toEqual(expect.arrayContaining(['creator-first-100-fans', 'how-language-models-answer']));
  });

  it('sits on the creator economy shelf', () => {
    expect(catalogSection(lesson.module.tags)).toBe('creator');
  });

  it('never says the AI reads the vault on its own', () => {
    const text = JSON.stringify(lesson).toLowerCase();
    expect(text).toContain('ask homie never reads the vault on its own');
  });

  it('answers knowledge management questions with this course', () => {
    expect(matchCourse('how do I build a second brain for my shop?')).toBe(SECOND_BRAIN_COURSE_ID);
    expect(matchCourse('any tips on knowledge management for small business?')).toBe(SECOND_BRAIN_COURSE_ID);
    expect(matchCourse('how should I organize my notes?')).toBe(SECOND_BRAIN_COURSE_ID);
    expect(matchCourse('how do I grow as a creator here?')).toBe('creator-first-100-fans');
    expect(matchCourse('why does chatgpt hallucinate?')).toBe('how-language-models-answer');
  });
});
