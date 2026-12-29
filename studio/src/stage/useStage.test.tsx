// @vitest-environment happy-dom
import { afterEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { PatternStore, StoredPattern } from '../patterns/patternStore.ts';
import { PatternStoreProvider } from '../patterns/PatternStoreProvider.tsx';
import { useStage, type StageState } from './useStage.ts';

afterEach(cleanup);

function renderStage(initialId: string | undefined) {
  const patterns = new Map<string, StoredPattern>([
    ['a', { id: 'a', name: 'kick', code: 's("bd")', editedAt: 0 }],
    ['b', { id: 'b', name: 'bass', code: 'note("c2")', editedAt: 0 }],
  ]);
  const loads: { id: string; resolve: () => void; reject: (err: Error) => void }[] = [];
  const store: PatternStore = {
    search: () => Promise.resolve([]),
    get: (id) =>
      new Promise((resolve, reject) => loads.push({ id, resolve: () => resolve(patterns.get(id)!), reject })),
    save: async (id, code) => {
      patterns.set(id, { ...patterns.get(id)!, code });
    },
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <PatternStoreProvider store={store}>{children}</PatternStoreProvider>
  );
  const hook = renderHook(({ id }) => useStage(id), { initialProps: { id: initialId }, wrapper });
  return { patterns, loads, ...hook };
}

const current = (stage: StageState) => (stage.status === 'ready' ? [stage.getCurrentCode(), stage.id] : null);

test('stages nothing without a wanted pattern', () => {
  const { result, loads } = renderStage(undefined);
  assert.equal(result.current.pattern, undefined);
  assert.equal(result.current.status, 'empty');
  assert.equal(loads.length, 0);
});

test('is ready once the first pattern arrives', async () => {
  const { result, loads } = renderStage('a');
  assert.equal(result.current.status, 'loading');
  assert.equal(current(result.current), null);

  await act(async () => loads[0].resolve());
  assert.equal(result.current.pattern?.name, 'kick');
  assert.deepEqual(current(result.current), ['s("bd")', 'a']);
});

test('reads edits as the current code without saving them', async () => {
  const { result, loads, patterns } = renderStage('a');
  await act(async () => loads[0].resolve());

  assert.equal(result.current.isModified, false);

  act(() => result.current.edit('s("bd*2")'));
  assert.deepEqual(current(result.current), ['s("bd*2")', 'a']);
  assert.equal(result.current.isModified, true);
  assert.equal(patterns.get('a')!.code, 's("bd")');

  await act(async () => result.current.save());
  assert.equal(patterns.get('a')!.code, 's("bd*2")');
  assert.equal(result.current.isModified, false);
});

test('reports edits as modified only for the pattern they were made on', async () => {
  const { result, loads, rerender } = renderStage('a');
  await act(async () => loads[0].resolve());
  act(() => result.current.edit('s("bd*2")'));

  rerender({ id: 'b' });
  assert.equal(result.current.isModified, true);

  await act(async () => loads[1].resolve());
  assert.equal(result.current.isModified, false);
});

test('keeps its callbacks across renders', async () => {
  const { result, loads, rerender } = renderStage('a');
  const { edit, save } = result.current;
  await act(async () => loads[0].resolve());
  rerender({ id: 'b' });

  assert.equal(result.current.edit, edit);
  assert.equal(result.current.save, save);
});

test('keeps the previous pattern on stage while the next one is pending', async () => {
  const { result, loads, rerender } = renderStage('a');
  await act(async () => loads[0].resolve());
  result.current.edit('s("bd*2")');

  rerender({ id: 'b' });
  assert.equal(result.current.pattern?.id, 'a');
  assert.equal(result.current.status, 'loading');
  assert.equal(current(result.current), null);

  await act(async () => loads[1].resolve());
  assert.equal(result.current.pattern?.name, 'bass');
  assert.deepEqual(current(result.current), ['note("c2")', 'b']);
});

test('keeps the previous pattern on stage and reports the error when a load fails', async () => {
  const { result, loads, rerender } = renderStage('a');
  await act(async () => loads[0].resolve());

  rerender({ id: 'b' });
  await act(async () => loads[1].reject(new Error('offline')));
  assert.equal(result.current.pattern?.id, 'a');
  assert.equal(result.current.status, 'failed');
  assert.equal(result.current.status === 'failed' && result.current.error.message, 'offline');
  assert.equal(current(result.current), null);
});

test('ignores a superseded load', async () => {
  const { result, loads, rerender } = renderStage('a');
  await act(async () => loads[0].resolve());

  rerender({ id: 'b' });
  rerender({ id: 'a' });
  await act(async () => loads[2].resolve());
  await act(async () => loads[1].resolve());
  assert.deepEqual(current(result.current), ['s("bd")', 'a']);
});
