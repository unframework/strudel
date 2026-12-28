// @vitest-environment happy-dom
import { afterEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { LoadPattern } from '../patterns/loadPattern.ts';
import { PatternStore, type StoredPattern } from '../patterns/patternStore.ts';
import { useStage } from './useStage.ts';

afterEach(cleanup);

function renderStage(initialId: string | undefined) {
  const store = new PatternStore([
    { id: 'a', name: 'kick', code: 's("bd")' },
    { id: 'b', name: 'bass', code: 'note("c2")' },
  ]);
  const loads: { id: string; resolve: () => void; reject: (err: Error) => void }[] = [];
  const loadPattern: LoadPattern = (id) =>
    new Promise<StoredPattern>((resolve, reject) => loads.push({ id, resolve: () => resolve(store.get(id)), reject }));
  const hook = renderHook(({ id }) => useStage(store, loadPattern, id), { initialProps: { id: initialId } });
  return { store, loads, ...hook };
}

const submitted = (stage: ReturnType<typeof useStage>) => {
  let submission: [string, string] | null = null;
  stage.submit((code, source) => (submission = [code, source]));
  return submission;
};

test('stages nothing without a wanted pattern', () => {
  const { result, loads } = renderStage(undefined);
  assert.equal(result.current.pattern, undefined);
  assert.equal(result.current.loading, null);
  assert.equal(loads.length, 0);
  assert.equal(submitted(result.current), null);
});

test('holds back submits until the first pattern arrives', async () => {
  const { result, loads } = renderStage('a');
  assert.deepEqual(result.current.loading, { id: 'a', error: undefined });
  assert.equal(submitted(result.current), null);

  await act(async () => loads[0].resolve());
  assert.equal(result.current.pattern?.name, 'kick');
  assert.equal(result.current.loading, null);
  assert.deepEqual(submitted(result.current), ['s("bd")', 'a']);
});

test('submits edits without saving them', async () => {
  const { result, loads, store } = renderStage('a');
  await act(async () => loads[0].resolve());

  result.current.edit('s("bd*2")');
  assert.deepEqual(submitted(result.current), ['s("bd*2")', 'a']);
  assert.equal(store.get('a').code, 's("bd")');

  result.current.save();
  assert.equal(store.get('a').code, 's("bd*2")');
});

test('keeps the previous pattern on stage while the next one is pending', async () => {
  const { result, loads, rerender } = renderStage('a');
  await act(async () => loads[0].resolve());
  result.current.edit('s("bd*2")');

  rerender({ id: 'b' });
  assert.equal(result.current.pattern?.id, 'a');
  assert.deepEqual(result.current.loading, { id: 'b', error: undefined });
  assert.equal(submitted(result.current), null);

  await act(async () => loads[1].resolve());
  assert.equal(result.current.pattern?.name, 'bass');
  assert.deepEqual(submitted(result.current), ['note("c2")', 'b']);
});

test('keeps the previous pattern on stage and reports the error when a load fails', async () => {
  const { result, loads, rerender } = renderStage('a');
  await act(async () => loads[0].resolve());

  rerender({ id: 'b' });
  await act(async () => loads[1].reject(new Error('offline')));
  assert.equal(result.current.pattern?.id, 'a');
  assert.equal(result.current.loading?.id, 'b');
  assert.equal(result.current.loading?.error?.message, 'offline');
  assert.equal(submitted(result.current), null);
});

test('ignores a superseded load', async () => {
  const { result, loads, rerender } = renderStage('a');
  await act(async () => loads[0].resolve());

  rerender({ id: 'b' });
  rerender({ id: 'a' });
  await act(async () => loads[2].resolve());
  await act(async () => loads[1].resolve());
  assert.equal(result.current.pattern?.id, 'a');
  assert.equal(result.current.loading, null);
});
