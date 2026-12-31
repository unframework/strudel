// @vitest-environment happy-dom
import { undo } from '@codemirror/commands';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { waitFor } from '@testing-library/react';
import assert from 'node:assert/strict';
import { afterEach, test } from 'vitest';
import type { ScheduledHap } from '../session/session.ts';
import { editHistory, editLog } from './editLog.ts';
import { hapHighlights } from './hapHighlights.ts';
import { playing, type PlayingFeed } from './playing.ts';

let view: EditorView | undefined;
afterEach(() => view?.destroy());

const code = 's("bd sd")';
const bd = { from: 3, to: 5 };
const sd = { from: 6, to: 8 };

function mount(doc: string, feed: PlayingFeed) {
  view = new EditorView({
    parent: document.body,
    state: EditorState.create({ doc, extensions: [editLog, editHistory, hapHighlights, playing(feed)] }),
  });
  return view;
}

const outlined = (view: EditorView) =>
  [...view.contentDOM.querySelectorAll<HTMLElement>('[style*="outline"]')].map((mark) => mark.textContent);

const feedOf = (haps: ScheduledHap[]): PlayingFeed => ({
  code,
  version: 1,
  locations: [bd, sd],
  sites: [],
  queryHaps: () => haps,
});

const sounding = (hap: Partial<ScheduledHap>): ScheduledHap => ({
  version: 1,
  start: 0,
  end: 1,
  locations: [],
  ...hap,
});

test('outlines the locations of active haps', async () => {
  const view = mount(code, feedOf([sounding({ locations: [sd] })]));

  await waitFor(() => assert.deepEqual(outlined(view), ['sd']));
});

test('marks follow edits made after the evaluation', async () => {
  const view = mount(code, feedOf([sounding({ locations: [sd] })]));
  view.dispatch({ changes: { from: 0, insert: '// x\n' } });

  await waitFor(() => assert.deepEqual(outlined(view), ['sd']));
});

test('marks come back when deleting them is undone', async () => {
  const view = mount(code, feedOf([sounding({ locations: [sd] })]));
  view.dispatch({ changes: { from: 0, to: code.length } });
  undo(view);

  await waitFor(() => assert.deepEqual(outlined(view), ['sd']));
});

test('skips a doc that differs from the evaluated code', async () => {
  const view = mount('s("hh sd")', feedOf([sounding({ locations: [sd] })]));

  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  assert.deepEqual(outlined(view), []);
});

test('skips haps of another evaluation', async () => {
  const view = mount(code, feedOf([sounding({ version: 2, locations: [bd] }), sounding({ locations: [sd] })]));

  await waitFor(() => assert.deepEqual(outlined(view), ['sd']));
});

test('uses the hap color, with markcss overriding the outline', async () => {
  const view = mount(
    code,
    feedOf([sounding({ locations: [bd], color: 'red' }), sounding({ locations: [sd], markcss: 'color: blue' })]),
  );

  await waitFor(() => assert.equal(view.contentDOM.querySelectorAll('[style*="red"], [style*="blue"]').length, 2));
});
