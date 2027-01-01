import { SCALING_CURRICULUM } from './scaling-curriculum';
import { SAFETY_CURRICULUM } from './safety-curriculum';
import { NETWORK_STATE_CURRICULUM } from './network-state-curriculum';
import { AGENTIC_ECONOMY_CURRICULUM } from './agentic-economy-curriculum';
import { FRONTIER_CURRICULUM, NEW_COURSE_IDS } from './frontier-curriculum';
import { MIGRATION_CURRICULUM } from './migration-curriculum';
import { BUSINESS_CURRICULUM } from './business-curriculum';

export { NEW_COURSE_IDS };

export const CURATED_CURRICULUM = [...SAFETY_CURRICULUM, ...NETWORK_STATE_CURRICULUM, ...AGENTIC_ECONOMY_CURRICULUM, ...FRONTIER_CURRICULUM, ...MIGRATION_CURRICULUM, ...BUSINESS_CURRICULUM, ...SCALING_CURRICULUM];
export const CURATED_MODULES = CURATED_CURRICULUM.map(({ module }) => module);

export function getCuratedLesson(id: string) {
  return CURATED_CURRICULUM.find(({ module }) => module.id === id);
}

/** The next course in the same series, so a finished course never ends in a dead end. */
export function nextCuratedLesson(id: string) {
  const index = CURATED_CURRICULUM.findIndex(({ module }) => module.id === id);
  if (index < 0) return undefined;
  const isNetwork = CURATED_CURRICULUM[index].module.tags.includes('network-states');
  const sameSeries = (entry: (typeof CURATED_CURRICULUM)[number]) => entry.module.tags.includes('network-states') === isNetwork;
  return CURATED_CURRICULUM.slice(index + 1).find(sameSeries) ?? CURATED_CURRICULUM.slice(0, index).find(sameSeries);
}

export type CatalogSection = 'ai' | 'safety' | 'network' | 'creator' | 'defi' | 'frontier' | 'premium';

/** Which catalog shelf a free course sits on, from its tags. */
export function catalogSection(tags: string[]): Exclude<CatalogSection, 'premium'> {
  if (tags.includes('ai')) return 'ai';
  if (tags.includes('network-states')) return 'network';
  if (tags.includes('creator-economy')) return 'creator';
  if (tags.includes('defi')) return 'defi';
  if (tags.includes('ethereum-scaling') || tags.includes('post-quantum') || tags.includes('decentralized-social')) return 'frontier';
  return 'safety';
}
