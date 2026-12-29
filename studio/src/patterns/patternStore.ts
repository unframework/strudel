import { sleep } from '../helpers/sleep.ts';
import { rankByName } from '../helpers/matchName.ts';

export interface PatternSummary {
  id: string;
  name: string;
}

export interface StoredPattern extends PatternSummary {
  code: string;
}

/** The pattern backend: every call is a round trip. */
export interface PatternStore {
  /** Patterns whose name matches `query`, best match first. */
  search(query: string): Promise<readonly PatternSummary[]>;
  get(id: string): Promise<StoredPattern>;
  save(id: string, code: string): Promise<void>;
}

export const randomLatency = () => 50 + Math.random() * 500;

/** An in-memory stand-in for the backend, answering after `latency()` ms. */
export function createMockPatternStore(seed: readonly StoredPattern[], latency: () => number): PatternStore {
  const patterns = new Map(seed.map((pattern) => [pattern.id, pattern]));
  const find = (id: string) => {
    const pattern = patterns.get(id);
    if (pattern === undefined) throw new Error(`no pattern ${id}`);
    return pattern;
  };

  return {
    async search(query) {
      await sleep(latency());
      return rankByName(query, [...patterns.values()]).map(({ item: { id, name } }) => ({ id, name }));
    },
    async get(id) {
      await sleep(latency());
      return find(id);
    },
    async save(id, code) {
      await sleep(latency());
      patterns.set(id, { ...find(id), code });
    },
  };
}
