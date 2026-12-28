import { sleep } from '../helpers/sleep.ts';
import type { PatternStore, StoredPattern } from './patternStore.ts';

export type LoadPattern = (id: string, signal: AbortSignal) => Promise<StoredPattern>;

export const createPatternLoad =
  (store: PatternStore, latency: () => number): LoadPattern =>
  async (id, signal) => {
    await sleep(latency(), signal);
    return store.get(id);
  };

export const randomLoadLatency = () => 200 + Math.random() * 600;
