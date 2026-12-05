/**
 * Lifecycle helpers for the vendored Learn corpus
 * (src/content/knowledge-base/articles.json).
 *
 * The knowledge-base repo retires an article by setting `status: "retired"`
 * (with `retiredAt` and `retiredReason`) instead of deleting it. Retired
 * articles stay in the file so old lesson links still resolve, but Learn
 * no longer offers them and kb-sync drops them from Neon.
 */

export interface ArticleLifecycle {
  status?: 'active' | 'retired' | string;
  retiredAt?: string;
  retiredReason?: string;
  reviewBy?: string;
}

export function isRetiredArticle(article: { status?: unknown }): boolean {
  return article.status === 'retired';
}

export function liveArticles<T extends { status?: unknown }>(articles: readonly T[]): T[] {
  return articles.filter((article) => !isRetiredArticle(article));
}
