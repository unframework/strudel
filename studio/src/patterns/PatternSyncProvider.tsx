import { createContext, useContext, type ReactNode } from 'react';
import type { PatternSync } from './patternSync.ts';

export type SyncSource = Pick<PatternSync, 'subscribe' | 'getSnapshot' | 'request'>;

const PatternSyncContext = createContext<SyncSource | null>(null);

export function usePatternSync(): SyncSource {
  const sync = useContext(PatternSyncContext);
  if (sync === null) throw new Error('no PatternSyncProvider');
  return sync;
}

export function PatternSyncProvider({ sync, children }: { sync: SyncSource; children: ReactNode }) {
  return <PatternSyncContext value={sync}>{children}</PatternSyncContext>;
}
