import { describe, expect, it } from 'vitest';
import { PatternStore } from '../patterns/patternStore.ts';
import { Stage } from './stage.ts';

function fakeStage() {
  const store = new PatternStore([
    { id: 'a', name: 'kick', code: 's("bd")' },
    { id: 'b', name: 'bass', code: 'note("c2")' },
  ]);
  return { store, stage: new Stage(store, 'a') };
}

describe('Stage', () => {
  it('starts with the stored code of its pattern', () => {
    const { stage } = fakeStage();
    expect(stage.getSnapshot().name).toBe('kick');
    expect(stage.getCode()).toBe('s("bd")');
  });

  it('keeps edits in the buffer without saving them', () => {
    const { store, stage } = fakeStage();
    stage.edit('s("bd*2")');
    expect(stage.getCode()).toBe('s("bd*2")');
    expect(store.get('a').code).toBe('s("bd")');
  });

  it('saves the buffer when switching to another pattern', () => {
    const { store, stage } = fakeStage();
    stage.edit('s("bd*2")');
    stage.open('b');

    expect(store.get('a').code).toBe('s("bd*2")');
    expect(stage.getSnapshot().name).toBe('bass');
    expect(stage.getCode()).toBe('note("c2")');
  });

  it('keeps the buffer when reopening the current pattern', () => {
    const { store, stage } = fakeStage();
    stage.edit('s("bd*2")');
    stage.open('a');

    expect(stage.getCode()).toBe('s("bd*2")');
    expect(store.get('a').code).toBe('s("bd")');
  });

  it('refuses unknown patterns', () => {
    const { stage } = fakeStage();
    expect(() => stage.open('nope')).toThrow('no pattern nope');
  });
});
