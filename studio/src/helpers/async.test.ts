// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useAction, useAsync, useDebouncedAsync, type Action, type AsyncState } from './async.ts';

afterEach(cleanup);

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type Props<T> = {
  op: (() => Promise<T>) | null;
  dep: unknown;
};

function renderAsync<T>(initialProps: Props<T>) {
  return renderHook(({ op, dep }: Props<T>) => useAsync(op, [dep]) as AsyncState<T>, { initialProps });
}

test('is pending until the operation resolves, then exposes the value', async () => {
  const d = deferred<string>();
  const { result } = renderAsync({ op: () => d.promise, dep: 'a' });

  assert.deepEqual(result.current, [undefined, undefined, true]);

  await act(async () => d.resolve('hi'));

  assert.deepEqual(result.current, ['hi', undefined, false]);
});

test('captures a rejection as an Error and clears pending', async () => {
  const d = deferred<string>();
  const { result } = renderAsync({ op: () => d.promise, dep: 'a' });

  await act(async () => d.reject(new Error('boom')));

  const [value, error, pending] = result.current;
  assert.equal(value, undefined);
  assert.ok(error instanceof Error);
  assert.equal(error.message, 'boom');
  assert.equal(pending, false);
});

test('a deps change drops the previous value at once', async () => {
  const { result, rerender } = renderAsync<string>({
    op: () => Promise.resolve('A'),
    dep: 'a',
  });
  await act(async () => {});
  assert.deepEqual(result.current, ['A', undefined, false]);

  const next = deferred<string>();
  rerender({ op: () => next.promise, dep: 'b' });
  assert.deepEqual(result.current, [undefined, undefined, true]);

  await act(async () => next.resolve('B'));
  assert.deepEqual(result.current, ['B', undefined, false]);
});

test('a settle from a superseded operation is ignored', async () => {
  const first = deferred<string>();
  const second = deferred<string>();
  const { result, rerender } = renderAsync<string>({
    op: () => first.promise,
    dep: 'a',
  });

  rerender({ op: () => second.promise, dep: 'b' });
  await act(async () => second.resolve('B'));
  assert.deepEqual(result.current, ['B', undefined, false]);

  await act(async () => first.resolve('A-late'));
  assert.deepEqual(result.current, ['B', undefined, false]);
});

test('a null operation is empty and never pending', () => {
  const { result } = renderAsync({ op: null, dep: 'a' });
  assert.deepEqual(result.current, [undefined, undefined, false]);
});

test('useAction starts idle', () => {
  const { result } = renderHook(() => useAction(async () => 'x'));
  assert.equal(result.current.status, 'idle');
});

test('useAction goes pending on run, then exposes the value', async () => {
  const d = deferred<string>();
  const { result } = renderHook(() => useAction(() => d.promise));

  act(() => result.current.run());
  const running: Action<[], string> = result.current;
  assert.equal(running.status, 'pending');

  await act(async () => d.resolve('path'));
  const settled: Action<[], string> = result.current;
  assert.equal(settled.status, 'done');
  if (settled.status === 'done') assert.equal(settled.value, 'path');
});

test('useAction forwards run args to the operation', async () => {
  const calls: number[] = [];
  const { result } = renderHook(() =>
    useAction(async (n: number) => {
      calls.push(n);
      return n * 2;
    }),
  );

  await act(async () => result.current.run(21));
  assert.deepEqual(calls, [21]);
  if (result.current.status === 'done') assert.equal(result.current.value, 42);
});

test('useAction captures a rejection as a normalized Error', async () => {
  const d = deferred<string>();
  const errors: Error[] = [];
  const { result } = renderHook(() => useAction(() => d.promise, { onError: (e) => errors.push(e) }));

  act(() => result.current.run());
  await act(async () => d.reject('plain string'));

  assert.equal(result.current.status, 'error');
  if (result.current.status === 'error') assert.equal(result.current.error.message, 'plain string');
  assert.equal(errors.length, 1);
  assert.equal(errors[0].message, 'plain string');
});

test('useAction calls onDone with the value', async () => {
  const d = deferred<string>();
  const seen: string[] = [];
  const { result } = renderHook(() => useAction(() => d.promise, { onDone: (v) => seen.push(v) }));

  act(() => result.current.run());
  await act(async () => d.resolve('done'));
  assert.deepEqual(seen, ['done']);
});

test('useAction throws when run while pending', () => {
  const d = deferred<string>();
  const { result } = renderHook(() => useAction(() => d.promise));

  act(() => result.current.run());
  assert.throws(() => result.current.run(), /already pending/);
});

test('useAction permits another run once settled', async () => {
  let d = deferred<string>();
  const { result } = renderHook(() => useAction(() => d.promise));

  act(() => result.current.run());
  await act(async () => d.reject(new Error('boom')));
  const errored: Action<[], string> = result.current;
  assert.equal(errored.status, 'error');

  d = deferred<string>();
  act(() => result.current.run());
  const rerunning: Action<[], string> = result.current;
  assert.equal(rerunning.status, 'pending');

  await act(async () => d.resolve('ok'));
  const settled: Action<[], string> = result.current;
  assert.equal(settled.status, 'done');
});

test('useAction captures a synchronous throw as an error outcome', async () => {
  const errors: Error[] = [];
  const { result } = renderHook(() =>
    useAction(
      (): Promise<string> => {
        throw new Error('sync boom');
      },
      { onError: (e) => errors.push(e) },
    ),
  );

  await act(async () => result.current.run());

  const settled: Action<[], string> = result.current;
  assert.equal(settled.status, 'error');
  if (settled.status === 'error') assert.equal(settled.error.message, 'sync boom');
  assert.deepEqual(
    errors.map((e) => e.message),
    ['sync boom'],
  );
});

test('useAction ignores a settle after unmount', async () => {
  const d = deferred<string>();
  const dones: string[] = [];
  const { result, unmount } = renderHook(() => useAction(() => d.promise, { onDone: (v) => dones.push(v) }));

  act(() => result.current.run());
  unmount();
  await act(async () => d.resolve('late'));
  assert.deepEqual(dones, []);
});

describe('useDebouncedAsync', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const done = (value: string): AsyncState<string> => [value, undefined, false];
  const failed = (message: string): AsyncState<string> => [undefined, new Error(message), false];
  const running = (): AsyncState<string> => [undefined, undefined, true];

  function renderDebounced(initial: AsyncState<string>) {
    const hook = renderHook(({ state }) => useDebouncedAsync(state), { initialProps: { state: initial } });
    return { result: hook.result, set: (state: AsyncState<string>) => hook.rerender({ state }) };
  }

  test('a fast run never shows as pending', () => {
    const { result, set } = renderDebounced(done('a'));

    set(running());
    assert.deepEqual(result.current, done('a'));

    act(() => vi.advanceTimersByTime(100));
    set(done('b'));
    assert.deepEqual(result.current, done('b'));

    act(() => vi.advanceTimersByTime(500));
    assert.deepEqual(result.current, done('b'));
  });

  test('a slow run shows as pending after the warm-up', () => {
    const { result, set } = renderDebounced(done('a'));

    set(running());
    act(() => vi.advanceTimersByTime(150));
    assert.equal(result.current[2], true);
  });

  test('holds pending for the minimum time before the outcome shows', () => {
    const { result, set } = renderDebounced(done('a'));

    set(running());
    act(() => vi.advanceTimersByTime(150));
    act(() => vi.advanceTimersByTime(100));
    set(done('b'));
    assert.equal(result.current[2], true);

    act(() => vi.advanceTimersByTime(299));
    assert.equal(result.current[2], true);

    act(() => vi.advanceTimersByTime(1));
    assert.deepEqual(result.current, done('b'));
  });

  test('an outcome past the minimum shows at once', () => {
    const { result, set } = renderDebounced(done('a'));

    set(running());
    act(() => vi.advanceTimersByTime(150));
    act(() => vi.advanceTimersByTime(1000));
    set(failed('index offline'));
    act(() => vi.advanceTimersByTime(0));
    assert.equal(result.current[1]?.message, 'index offline');
    assert.equal(result.current[2], false);
  });

  test('a new run during the hold keeps the clock running', () => {
    const { result, set } = renderDebounced(done('a'));

    set(running());
    act(() => vi.advanceTimersByTime(150));
    act(() => vi.advanceTimersByTime(200));
    set(done('b'));
    set(running());
    act(() => vi.advanceTimersByTime(200));
    set(done('c'));
    act(() => vi.advanceTimersByTime(0));
    assert.deepEqual(result.current, done('c'));
  });

  test('a superseding run does not restart the warm-up', () => {
    const { result, set } = renderDebounced(done('a'));

    set(running());
    act(() => vi.advanceTimersByTime(100));
    set(running());
    act(() => vi.advanceTimersByTime(50));
    assert.equal(result.current[2], true);
  });

  test('warms up on mount too', () => {
    const { result } = renderDebounced(running());
    assert.equal(result.current[2], false);

    act(() => vi.advanceTimersByTime(150));
    assert.equal(result.current[2], true);
  });
});
