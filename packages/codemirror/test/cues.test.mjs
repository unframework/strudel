import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { cueRun } from '@strudel/core';
import { insertCueIds } from '../cues.mjs';

function fakeView(doc) {
  const view = {
    state: EditorState.create({ doc }),
    dispatch: (spec) => (view.state = view.state.update(spec).state),
  };
  return view;
}

function mint(at, isClaimed = true) {
  const id = cueRun.mint(new Set());
  if (isClaimed) {
    cueRun.arm(id, 1, 0);
  }
  return { id, at, insert: '!' };
}

describe('insertCueIds', () => {
  it('writes every minted id into its call in one change', () => {
    const code = 'enter(1)\nexit(2)';
    const view = fakeView(code);

    insertCueIds(view, { code, meta: { cueMints: [mint(7), mint(15)] } });

    expect(view.state.doc.toString()).toBe('enter(1!)\nexit(2!)');
  });

  it('writes into the evaluated block only', () => {
    const doc = 'enter(1)\n\n\nexit(2)';
    const view = fakeView(doc);

    insertCueIds(view, { code: 'exit(2)', range: [11, 18], meta: { cueMints: [mint(17)] } });

    expect(view.state.doc.toString()).toBe('enter(1)\n\n\nexit(2!)');
  });

  it('leaves the code alone when it was edited during evaluation', () => {
    const view = fakeView('enter(10)');

    insertCueIds(view, { code: 'enter(1)', meta: { cueMints: [mint(7)] } });

    expect(view.state.doc.toString()).toBe('enter(10)');
  });

  it('skips ids that no pattern used', () => {
    const code = 'enter(1)';
    const view = fakeView(code);

    insertCueIds(view, { code, meta: { cueMints: [mint(7, false)] } });

    expect(view.state.doc.toString()).toBe(code);
  });
});
