// @vitest-environment happy-dom
import { afterEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useAsync } from './async.ts';
import { useLastAsyncValue } from './useLastAsyncValue.ts';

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

function renderLast(initial: Promise<string>) {
  return renderHook(
    ({ op }) => {
      const state = useAsync(() => op, [op]);
      return { state, last: useLastAsyncValue(state) };
    },
    { initialProps: { op: initial } },
  );
}

test('keeps the previous value while the next run is pending', async () => {
  const { result, rerender } = renderLast(Promise.resolve('a'));
  await act(async () => {});

  rerender({ op: deferred<string>().promise });

  assert.equal(result.current.state[2], true);
  assert.equal(result.current.last, 'a');
});

test('keeps the previous value when the next run fails', async () => {
  const { result, rerender } = renderLast(Promise.resolve('a'));
  await act(async () => {});

  const next = deferred<string>();
  rerender({ op: next.promise });
  await act(async () => next.reject(new Error('index offline')));

  assert.equal(result.current.state[1]?.message, 'index offline');
  assert.equal(result.current.last, 'a');
});

test('takes the next value as soon as it settles', async () => {
  const { result, rerender } = renderLast(Promise.resolve('a'));
  await act(async () => {});

  const next = deferred<string>();
  rerender({ op: next.promise });
  await act(async () => next.resolve('ab'));

  assert.equal(result.current.last, 'ab');
});
