import { describe, expect, it } from 'vitest';
import type { LoadPattern } from '../patterns/loadPattern.ts';
import { PatternStore, type StoredPattern } from '../patterns/patternStore.ts';
import { Stage } from './stage.ts';

function fakeStage() {
  const store = new PatternStore([
    { id: 'a', name: 'kick', code: 's("bd")' },
    { id: 'b', name: 'bass', code: 'note("c2")' },
    { id: 'c', name: 'hats', code: 's("hh*8")' },
  ]);
  const loads: { id: string; signal: AbortSignal; resolve: () => void; reject: (err: Error) => void }[] = [];
  const loadPattern: LoadPattern = (id, signal) =>
    new Promise<StoredPattern>((resolve, reject) =>
      loads.push({ id, signal, resolve: () => resolve(store.get(id)), reject }),
    );
  return { store, stage: new Stage(store, loadPattern, 'a'), loads };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

const submitted = (stage: Stage) => {
  let submission: [string, string] | null = null;
  stage.submit((code, source) => (submission = [code, source]));
  return submission;
};

describe('Stage', () => {
  it('starts with the stored code of its pattern', () => {
    const { stage } = fakeStage();
    expect(stage.getSnapshot()).toMatchObject({ pattern: { name: 'kick' }, loading: null });
    expect(stage.getCode()).toBe('s("bd")');
  });

  it('keeps edits in the buffer without saving them', () => {
    const { store, stage } = fakeStage();
    stage.edit('s("bd*2")');
    expect(stage.getCode()).toBe('s("bd*2")');
    expect(store.get('a').code).toBe('s("bd")');
  });

  it('submits the buffer with its pattern as the source', () => {
    const { stage } = fakeStage();
    stage.edit('s("bd*2")');
    expect(submitted(stage)).toEqual(['s("bd*2")', 'a']);
  });

  it('keeps the buffer on stage and holds back submits while the next pattern is pending', () => {
    const { store, stage } = fakeStage();
    stage.edit('s("bd*2")');
    stage.load('b');

    expect(stage.getSnapshot()).toMatchObject({ pattern: { id: 'a' }, loading: { id: 'b', status: 'pending' } });
    expect(stage.getCode()).toBe('s("bd*2")');
    expect(store.get('a').code).toBe('s("bd")');
    expect(submitted(stage)).toBeNull();
  });

  it('saves the buffer when the next pattern arrives', async () => {
    const { store, stage, loads } = fakeStage();
    stage.edit('s("bd*2")');
    stage.load('b');
    loads[0].resolve();
    await settle();

    expect(store.get('a').code).toBe('s("bd*2")');
    expect(stage.getSnapshot()).toMatchObject({ pattern: { name: 'bass' }, loading: null });
    expect(stage.getCode()).toBe('note("c2")');
  });

  it('aborts a superseded load and ignores its late arrival', async () => {
    const { stage, loads } = fakeStage();
    stage.load('b');
    stage.load('c');
    loads[1].resolve();
    loads[0].resolve();
    await settle();

    expect(loads[0].signal.aborted).toBe(true);
    expect(stage.getSnapshot().pattern.id).toBe('c');
  });

  it('does not restart a load that is already pending', () => {
    const { stage, loads } = fakeStage();
    stage.load('b');
    stage.load('b');
    expect(loads).toHaveLength(1);
  });

  it('keeps the buffer and reports the error when a load fails', async () => {
    const { store, stage, loads } = fakeStage();
    stage.edit('s("bd*2")');
    stage.load('b');
    loads[0].reject(new Error('offline'));
    await settle();

    expect(stage.getSnapshot()).toMatchObject({
      pattern: { id: 'a' },
      loading: { id: 'b', status: 'failed', error: 'offline' },
    });
    expect(stage.getCode()).toBe('s("bd*2")');
    expect(store.get('a').code).toBe('s("bd")');
    expect(submitted(stage)).toBeNull();
  });

  it('retries a failed load when picked again', async () => {
    const { stage, loads } = fakeStage();
    stage.load('b');
    loads[0].reject(new Error('offline'));
    await settle();
    stage.load('b');

    expect(loads).toHaveLength(2);
    expect(stage.getSnapshot().loading).toEqual({ id: 'b', status: 'pending' });
  });

  it('returns to the buffer when its own pattern is picked during a load', () => {
    const { stage, loads } = fakeStage();
    stage.edit('s("bd*2")');
    stage.load('b');
    stage.load('a');

    expect(loads[0].signal.aborted).toBe(true);
    expect(stage.getSnapshot()).toMatchObject({ pattern: { id: 'a' }, loading: null });
    expect(submitted(stage)).toEqual(['s("bd*2")', 'a']);
  });
});
