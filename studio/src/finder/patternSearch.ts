import type { StoredPattern } from '../patterns/patternStore.ts';
import { sleep } from '../helpers/sleep.ts';
import type { Search } from './searchTracker.ts';
import { rankByName } from './matchName.ts';

export interface PatternHit {
  id: string;
  name: string;
  indices: number[];
}

export const randomLatency = () => 50 + Math.random() * 250;

export const createPatternSearch =
  (patterns: readonly StoredPattern[], latency: () => number): Search<PatternHit> =>
  async (query, signal) => {
    await sleep(latency(), signal);
    return rankByName(query, patterns).map(({ item, match }) => ({
      id: item.id,
      name: item.name,
      indices: match.indices,
    }));
  };
