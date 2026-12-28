import { sleep } from '../helpers/sleep.ts';
import type { PatternStore, StoredPattern } from './patternStore.ts';

export type LoadPattern = (id: string) => Promise<StoredPattern>;

export const createPatternLoad =
  (store: PatternStore, latency: () => number): LoadPattern =>
  async (id) => {
    await sleep(latency());
    return store.get(id);
  };

export const randomLoadLatency = () => 200 + Math.random() * 600;
