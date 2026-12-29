import { createContext, useContext, type ReactNode } from 'react';
import type { PatternStore } from './patternStore.ts';

const PatternStoreContext = createContext<PatternStore | null>(null);

export function usePatternStore(): PatternStore {
  const store = useContext(PatternStoreContext);
  if (store === null) throw new Error('no PatternStoreProvider');
  return store;
}

export function PatternStoreProvider({ store, children }: { store: PatternStore; children: ReactNode }) {
  return <PatternStoreContext value={store}>{children}</PatternStoreContext>;
}
