import type { SyncSnapshot } from './patternSync.ts';
import type { SyncSource } from './PatternSyncProvider.tsx';

export function staticSync(snapshot: Partial<SyncSnapshot>): SyncSource {
  const full: SyncSnapshot = {
    configured: true,
    online: true,
    running: false,
    unsyncedCount: undefined,
    lastSyncedAt: undefined,
    error: null,
    ...snapshot,
  };
  return { subscribe: () => () => {}, getSnapshot: () => full, request: () => {} };
}
