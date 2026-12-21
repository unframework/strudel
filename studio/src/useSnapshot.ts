import { useSyncExternalStore } from 'react';

export const useSnapshot = <T>(store: { subscribe: (listener: () => void) => () => void; getSnapshot: () => T }) =>
  useSyncExternalStore(store.subscribe, store.getSnapshot);
