import { SAFETY_CURRICULUM } from './safety-curriculum';
import { NETWORK_STATE_CURRICULUM } from './network-state-curriculum';
import { AGENTIC_ECONOMY_CURRICULUM } from './agentic-economy-curriculum';

export const CURATED_CURRICULUM = [...SAFETY_CURRICULUM, ...NETWORK_STATE_CURRICULUM, ...AGENTIC_ECONOMY_CURRICULUM];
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
