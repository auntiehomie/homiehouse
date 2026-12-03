import { buildLessonCards } from '@/lib/lesson-cards';
import { getCuratedLesson, CURATED_CURRICULUM } from '@/lib/curated-curriculum';
import { creatorEconomyModules, CREATOR_ECONOMY_CONTEXT } from '@/lib/creator-economy';
import { getPremiumLessonContent } from '@/lib/premium-curriculum';

const lesson = {
  intro: 'Intro.',
  concepts: [{ title: 'A', explanation: 'One. Two. Three. Four. Five.', analogy: 'Like a thing.' }],
  practicalExample: 'Example.',
  quickActions: ['Do it'],
  summary: 'Summary.',
  quiz: [
    { question: 'Q1?', options: ['a', 'b'], correctIndex: 0, explanation: 'Because.' },
    { question: 'Q2?', options: ['a', 'b'], correctIndex: 1, explanation: 'Because.' },
  ],
};

it('builds the full deck in order: intro, objectives, why, concepts, example, actions, summary, quiz, complete', () => {
  const cards = buildLessonCards(lesson, { objectives: ['Learn A'], whyItMatters: 'It matters.' });
  expect(cards.map(c => c.type)).toEqual([
    'intro', 'objectives', 'why', 'concept', 'concept', 'concept', 'concept', 'example', 'actions', 'summary', 'quiz', 'quiz', 'complete',
  ]);
  expect(cards.filter(c => c.type === 'quiz').map(c => c.label)).toEqual(['Question 1 of 2', 'Question 2 of 2']);
});

it('chunks long concepts into at most four text cards plus the analogy', () => {
  const concepts = buildLessonCards(lesson).filter(c => c.type === 'concept');
  expect(concepts).toHaveLength(4);
  expect(concepts.at(-1)).toMatchObject({ isAnalogy: true, analogy: 'Like a thing.' });
});

it('can omit the quiz and completion cards and skips empty sections', () => {
  const cards = buildLessonCards({ ...lesson, practicalExample: '', quickActions: [] }, { includeQuiz: false, includeComplete: false });
  expect(cards.map(c => c.type)).not.toContain('quiz');
  expect(cards.map(c => c.type)).not.toContain('complete');
  expect(cards.map(c => c.type)).not.toContain('example');
});

it('gives every single course a quiz in its deck', () => {
  for (const curated of CURATED_CURRICULUM) {
    const cards = buildLessonCards(curated, { objectives: curated.module.objectives });
    expect(cards.some(c => c.type === 'quiz')).toBe(true);
  }
  expect(getCuratedLesson(CURATED_CURRICULUM[0].module.id)).toBeDefined();
});

describe('creator economy history', () => {
  it('opens the creator path with a dated history module', () => {
    const [first] = creatorEconomyModules('beginner');
    expect(first.id).toBe('creator-economy-history');
    expect(first.title).toMatch(/history/i);
  });
  it('tells lesson generation to teach creator topics as a dated timeline', () => {
    expect(CREATOR_ECONOMY_CONTEXT).toMatch(/Historical framing \(required\)/);
    for (const anchor of ['2007', '2013', '2017', '2021']) expect(CREATOR_ECONOMY_CONTEXT).toContain(anchor);
  });
  it('adds a history concept to the premium creator monetization lesson', () => {
    const content = getPremiumLessonContent('prem-creator-monetization');
    expect(content?.concepts[0].title).toMatch(/history/i);
    expect(content?.concepts[0].explanation).toContain('Patreon (2013)');
  });
});
