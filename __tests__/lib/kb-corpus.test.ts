const mockSql = Object.assign(jest.fn(), { query: jest.fn(), unsafe: jest.fn() });
jest.mock('@/lib/db', () => ({ sql: mockSql }));
jest.mock('@/lib/agent-context', () => ({ indexKnowledgeBaseArticles: jest.fn().mockResolvedValue(0) }));

const article = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Agents article ${id}`,
  url: `https://example.com/${id}`,
  source: 'example.com',
  tags: ['ai', 'agents'],
  summary: `Summary for ${id}.`,
  learningPoints: ['First point.', 'Second point.'],
  addedAt: '2026-11-01',
  reviewStatus: 'curated-summary',
  ...extra,
});

jest.mock('@/content/knowledge-base/articles.json', () => ({
  version: 1,
  articles: [
    article('live-one'),
    article('retired-one', { status: 'retired', retiredAt: '2026-12-01', retiredReason: 'Superseded.' }),
    article('live-two', { status: 'active', reviewBy: '2027-06-01' }),
  ],
}));

import { isRetiredArticle, liveArticles } from '@/lib/kb-corpus';
import { getKBModulesForTrack } from '@/lib/kb-curriculum';
import { syncKnowledgeBase } from '@/lib/kb-sync';

beforeEach(() => {
  jest.clearAllMocks();
  mockSql.query.mockResolvedValue([]);
  mockSql.mockResolvedValue([]);
});

it('treats only status "retired" as retired', () => {
  expect(isRetiredArticle({ status: 'retired' })).toBe(true);
  expect(isRetiredArticle({ status: 'active' })).toBe(false);
  expect(isRetiredArticle({})).toBe(false);
  expect(liveArticles([{ id: 'a' }, { id: 'b', status: 'retired' }]).map((a) => a.id)).toEqual(['a']);
});

it('leaves retired articles out of Learn modules', async () => {
  const modules = await getKBModulesForTrack('ai', 'beginner', 10);
  const ids = modules.map((m) => m.sourceArticleId);
  expect(ids).toEqual(expect.arrayContaining(['live-one', 'live-two']));
  expect(ids).not.toContain('retired-one');
});

it('does not sync retired articles to Neon, so the reconcile step removes them', async () => {
  const dry = await syncKnowledgeBase({ dryRun: true });
  expect(dry).toMatchObject({ fetched: 2, wouldUpsert: 2, errors: [] });

  mockSql.mockImplementation(async (parts: TemplateStringsArray) =>
    parts.join('').includes('COUNT(*)') ? [{ usable: 2 }] : []
  );
  await syncKnowledgeBase({ skipIndex: true });
  const inserted = mockSql.mock.calls
    .filter((call) => call[0].join('').includes('INSERT INTO kb_articles'))
    .map((call) => call[1]);
  expect(inserted).toEqual(['Agents article live-one', 'Agents article live-two']);
  const reconcile = mockSql.mock.calls.find((call) => call[0].join('').includes('DELETE FROM kb_articles'));
  expect(reconcile?.[1]).toEqual(['agents article live-one', 'agents article live-two']);
});
