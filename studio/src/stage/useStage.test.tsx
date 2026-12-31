// @vitest-environment happy-dom
import { afterEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { undo } from '@codemirror/commands';
import { playingFacet } from '../editor/playing.ts';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { PatternStore, StoredPattern } from '../patterns/patternStore.ts';
import { PatternStoreProvider } from '../patterns/PatternStoreProvider.tsx';
import { bootedFakeDeck } from '../session/fakeSession.ts';
import type { SessionDeck } from '../session/sessionDeck.ts';
import { SessionDeckProvider } from '../session/SessionDeckProvider.tsx';
import { useStage, type StageState } from './useStage.ts';

afterEach(cleanup);

const unbooted = new Promise<SessionDeck>(() => {});

function renderStage(initialId: string | undefined, boot = unbooted) {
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
    <PatternStoreProvider store={store}>
      <SessionDeckProvider boot={boot}>{children}</SessionDeckProvider>
    </PatternStoreProvider>
  );
  const hook = renderHook(({ id }) => useStage(id), { initialProps: { id: initialId }, wrapper });
  return { patterns, loads, ...hook };
}

const current = (stage: StageState) => (stage.status === 'ready' ? [stage.view!.state.doc.toString(), stage.id] : null);

const edit = (stage: StageState, code: string) =>
  stage.view!.dispatch({ changes: { from: 0, to: stage.view!.state.doc.length, insert: code } });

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

  act(() => edit(result.current, 's("bd*2")'));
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
  act(() => edit(result.current, 's("bd*2")'));

  rerender({ id: 'b' });
  assert.equal(result.current.isModified, true);

  await act(async () => loads[1].resolve());
  assert.equal(result.current.isModified, false);
});

test('keeps its callbacks across renders', async () => {
  const { result, loads, rerender } = renderStage('a');
  const { save } = result.current;
  await act(async () => loads[0].resolve());
  rerender({ id: 'b' });

  assert.equal(result.current.save, save);
});

test('keeps the previous pattern on stage while the next one is pending', async () => {
  const { result, loads, rerender } = renderStage('a');
  await act(async () => loads[0].resolve());
  act(() => edit(result.current, 's("bd*2")'));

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

test('is editable only while ready', async () => {
  const { result, loads, rerender } = renderStage('a');
  assert.equal(result.current.view!.state.readOnly, true);

  await act(async () => loads[0].resolve());
  assert.equal(result.current.view!.state.readOnly, false);

  rerender({ id: 'b' });
  assert.equal(result.current.view!.state.readOnly, true);
});

test('is no longer modified once edits are undone back to the saved code', async () => {
  const { result, loads } = renderStage('a');
  await act(async () => loads[0].resolve());
  act(() => edit(result.current, 's("bd*2")'));

  act(() => undo(result.current.view!));
  assert.equal(result.current.isModified, false);
});

test('rewrites with inserts as an undo step of its own, as a modification', async () => {
  const { result, loads } = renderStage('a');
  await act(async () => loads[0].resolve());
  const stage = result.current;
  assert.equal(stage.status, 'ready');
  act(() => stage.view!.dispatch({ changes: { from: 0, insert: 'x.' }, userEvent: 'input.type' }));

  let rewritten = '';
  act(() => {
    rewritten = stage.status === 'ready' ? stage.rewrite((code) => [{ at: code.length, text: '.fast(2)' }]).code : '';
  });
  assert.equal(rewritten, 'x.s("bd").fast(2)');
  assert.equal(current(result.current)?.[0], rewritten);
  assert.equal(result.current.isModified, true);

  undo(stage.view!);
  assert.equal(stage.view!.state.doc.toString(), 'x.s("bd")');
});

test('feeds the editor the playing evaluation only while its pattern is on stage', async () => {
  const { result, loads, rerender } = renderStage('a', bootedFakeDeck({ code: 's("bd")', meta: { patternId: 'a' } }));
  await act(async () => loads[0].resolve());
  assert.equal(result.current.view!.state.facet(playingFacet)?.code, 's("bd")');

  rerender({ id: 'b' });
  await act(async () => loads[1].resolve());
  assert.equal(result.current.view!.state.facet(playingFacet), null);
});

test('tells whether another pattern is playing', async () => {
  const { result, loads, rerender } = renderStage('a', bootedFakeDeck({ code: 's("bd")', meta: { patternId: 'a' } }));
  await act(async () => loads[0].resolve());
  assert.equal(result.current.isAnotherPlaying, false);

  rerender({ id: 'b' });
  await act(async () => loads[1].resolve());
  assert.equal(result.current.isAnotherPlaying, true);
});

test('reports a failed evaluation only while its pattern is on stage', async () => {
  const { result, loads, rerender } = renderStage('a', bootedFakeDeck({ code: 'broken', meta: { patternId: 'a' } }));
  await act(async () => loads[0].resolve());
  assert.equal(result.current.evalError, 'Unexpected token');

  rerender({ id: 'b' });
  await act(async () => loads[1].resolve());
  assert.equal(result.current.evalError, null);
});
