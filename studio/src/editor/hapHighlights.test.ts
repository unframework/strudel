// @vitest-environment happy-dom
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { waitFor } from '@testing-library/react';
import assert from 'node:assert/strict';
import { afterEach, test } from 'vitest';
import type { ActiveHap } from '../session/session.ts';
import { hapHighlights, highlightFeed, type HighlightFeed } from './hapHighlights.ts';

let view: EditorView | undefined;
afterEach(() => view?.destroy());

const code = 's("bd sd")';
const bd = { from: 3, to: 5 };
const sd = { from: 6, to: 8 };

function mount(doc: string, feed: HighlightFeed) {
  view = new EditorView({
    parent: document.body,
    state: EditorState.create({ doc, extensions: [hapHighlights, highlightFeed(feed)] }),
  });
  return view;
}

const outlined = (view: EditorView) =>
  [...view.contentDOM.querySelectorAll<HTMLElement>('[style*="outline"]')].map((mark) => mark.textContent);

const feedOf = (haps: ActiveHap[]): HighlightFeed => ({ code, locations: [bd, sd], queryHaps: () => haps });

test('outlines the locations of active haps', async () => {
  const view = mount(code, feedOf([{ begin: 0, locations: [sd] }]));

  await waitFor(() => assert.deepEqual(outlined(view), ['sd']));
});

test('marks follow edits made after the evaluation', async () => {
  const view = mount(code, feedOf([{ begin: 0, locations: [sd] }]));
  view.dispatch({ changes: { from: 0, insert: '// x\n' } });

  await waitFor(() => assert.deepEqual(outlined(view), ['sd']));
});

test('skips a doc that differs from the evaluated code', async () => {
  const view = mount('s("hh sd")', feedOf([{ begin: 0, locations: [sd] }]));

  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  assert.deepEqual(outlined(view), []);
});

test('uses the hap color, with markcss overriding the outline', async () => {
  const view = mount(
    code,
    feedOf([
      { begin: 0, locations: [bd], color: 'red' },
      { begin: 0, locations: [sd], markcss: 'color: blue' },
    ]),
  );

  await waitFor(() => assert.equal(view.contentDOM.querySelectorAll('[style*="red"], [style*="blue"]').length, 2));
});
