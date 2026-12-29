import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type DependencyList } from 'react';

export type AsyncState<T> = [value: T | undefined, error: Error | undefined, pending: boolean];

const IDLE: AsyncState<never> = [undefined, undefined, false];

// One run of an async operation as a subscribable store
type Launch<T> = {
  subscribe: (onChange: () => void) => () => void;
  getSnapshot: () => AsyncState<T>;
  activate: () => void;
};

const IDLE_LAUNCH: Launch<never> = {
  subscribe: () => () => {},
  getSnapshot: () => IDLE,
  activate: () => {},
};

function createLaunch<T>(operation: (() => Promise<T>) | null): Launch<T> {
  if (!operation) return IDLE_LAUNCH;

  const listeners = new Set<() => void>();
  let snapshot: AsyncState<T> = [undefined, undefined, true];
  let started = false;

  const settle = (next: AsyncState<T>) => {
    snapshot = next;
    listeners.forEach((notify) => notify());
    listeners.clear();
  };

  return {
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    getSnapshot: () => snapshot,
    activate() {
      if (started) return;
      started = true;

      operation().then(
        (value) => settle([value, undefined, false]),
        (err: unknown) => settle([undefined, err instanceof Error ? err : new Error(String(err)), false]),
      );
    },
  };
}

/**
 * Async `operation`, re-running when `deps` change. Each change mints a fresh launch
 * during render, so a stale result never outlives the deps that produced it.
 */
export function useAsync<T>(operation: (() => Promise<T>) | null, deps: DependencyList): AsyncState<T> {
  const operationRef = useRef(operation);
  operationRef.current = operation;

  const launch = useMemo<Launch<T>>(
    () => createLaunch(operationRef.current),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    deps,
  );

  useEffect(() => launch.activate(), [launch]);

  return useSyncExternalStore(launch.subscribe, launch.getSnapshot);
}

const WARM_UP_MS = 150;
const MIN_PENDING_MS = 400;

/**
 * `state` with its pending phase smoothed against blinking: a run that settles within
 * the warm-up never shows as pending (the previous outcome stays), and once pending
 * shows, it holds for a minimum time before the next outcome replaces it.
 */
export function useDebouncedAsync<T>(state: AsyncState<T>): AsyncState<T> {
  const [shown, setShown] = useState<AsyncState<T>>(state[2] ? IDLE : state);
  const latestRef = useRef(state);
  latestRef.current = state;
  const pendingSince = useRef(0);
  const pending = state[2];
  const shownPending = shown[2];

  // a settled run with no pending on screen passes straight through
  if (!pending && !shownPending && state !== shown) setShown(state);

  useEffect(() => {
    if (pending === shownPending) return;
    const delay = pending ? WARM_UP_MS : pendingSince.current + MIN_PENDING_MS - Date.now();
    const timer = setTimeout(() => {
      if (pending) pendingSince.current = Date.now();
      setShown(latestRef.current);
    }, delay);
    return () => clearTimeout(timer);
  }, [pending, shownPending]);

  return !pending && !shownPending ? state : shown;
}

type ActionOutcome<T> =
  { status: 'idle' } | { status: 'pending' } | { status: 'done'; value: T } | { status: 'error'; error: Error };

/**
 * An imperative async operation and the outcome of its latest launch. Sticky:
 * a settled outcome stands until the next `run`, which flips it back through
 * `pending`. `run` while already pending throws — guard the trigger.
 */
export type Action<A extends unknown[], T> = {
  run: (...args: A) => void;
} & ActionOutcome<T>;

// One imperative launch as a subscribable store: the promise lifecycle owns the
// outcome, the hook observes whichever launch is current. Single-shot, like a
// deps-minted `Launch` — `run` mints a fresh one instead of a deps change.
type ActionLaunch<T> = {
  subscribe: (onChange: () => void) => () => void;
  getOutcome: () => ActionOutcome<T>;
};

const IDLE_OUTCOME: ActionOutcome<never> = { status: 'idle' };

const IDLE_ACTION_LAUNCH: ActionLaunch<never> = {
  subscribe: () => () => {},
  getOutcome: () => IDLE_OUTCOME,
};

function launchAction<T>(operation: () => Promise<T>): ActionLaunch<T> {
  const listeners = new Set<() => void>();
  let outcome: ActionOutcome<T> = { status: 'pending' };

  const settle = (next: ActionOutcome<T>) => {
    outcome = next;
    listeners.forEach((notify) => notify());
    listeners.clear();
  };

  operation().then(
    (value) => settle({ status: 'done', value }),
    (err: unknown) =>
      settle({
        status: 'error',
        error: err instanceof Error ? err : new Error(String(err)),
      }),
  );

  return {
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    getOutcome: () => outcome,
  };
}

/**
 * Tracks a user-triggered async `operation` (dump a log, submit a first prompt).
 * The imperative dual of `useAsync`: each `run` mints a fresh single-shot launch
 * and observes it. `onDone`/`onError` fire from an effect on the outcome, so they
 * thread through the hook's mounted-ness — safe to navigate or set parent state.
 */
export function useAction<A extends unknown[], T>(
  operation: (...args: A) => Promise<T>,
  opts?: { onDone?: (value: T) => void; onError?: (error: Error) => void },
): Action<A, T> {
  const operationRef = useRef(operation);
  operationRef.current = operation;
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const [launch, setLaunch] = useState<ActionLaunch<T>>(IDLE_ACTION_LAUNCH);
  const launchRef = useRef(launch);
  launchRef.current = launch;

  const run = useCallback((...args: A) => {
    if (launchRef.current.getOutcome().status === 'pending') throw new Error('action is already pending');

    const op = operationRef.current;
    // async wrapper lands a synchronous throw as an error outcome, not at the call site
    const next = launchAction(async () => op(...args));
    launchRef.current = next; // lockstep so a same-tick re-run still sees pending
    setLaunch(next);
  }, []);

  const outcome = useSyncExternalStore(launch.subscribe, launch.getOutcome);

  useEffect(() => {
    if (outcome.status === 'done') optsRef.current?.onDone?.(outcome.value);
    else if (outcome.status === 'error') optsRef.current?.onError?.(outcome.error);
  }, [outcome]);

  return { ...outcome, run };
}
