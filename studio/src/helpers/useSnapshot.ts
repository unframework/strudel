import { useSyncExternalStore } from 'react';

interface Store<T> {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => T;
}

const subscribeToNothing = () => () => {};

export const useSnapshot = <T>(store: Store<T>) => useSyncExternalStore(store.subscribe, store.getSnapshot);

export const useOptionalSnapshot = <T, F>(store: Store<T> | null, fallback: F): T | F =>
  useSyncExternalStore<T | F>(store?.subscribe ?? subscribeToNothing, store?.getSnapshot ?? (() => fallback));
