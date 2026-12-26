import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateCorpus } from './pull-knowledge-base.mjs';

const article = { id: 'sample', title: 'Sample', url: 'https://example.com', source: 'Example', summary: 'Summary', tags: ['example'], learningPoints: ['One', 'Two'], level: 'beginner' };
test('accepts every supported reading level', () => {
  for (const level of ['beginner', 'intermediate', 'advanced']) assert.deepEqual(validateCorpus({ articles: [{ ...article, level }] }), []);
});
test('rejects missing, null, invalid and incorrectly cased levels', () => {
  for (const level of [undefined, null, '', 'expert', 'Beginner', 1]) assert.ok(validateCorpus({ articles: [{ ...article, level }] }).some(e => e.includes('level must be')));
});
test('rejects malformed records without throwing', () => {
  assert.ok(validateCorpus({ articles: [null] }).length);
});
test('rejects a mixed corpus with one unclassified article', () => {
  assert.ok(validateCorpus({ articles: [article, { ...article, id: 'other', level: undefined }] }).length);
});
test('validates the entire vendored corpus', () => {
  const data = JSON.parse(readFileSync(new URL('../src/content/knowledge-base/articles.json', import.meta.url), 'utf8'));
  assert.deepEqual(validateCorpus(data), []);
});
