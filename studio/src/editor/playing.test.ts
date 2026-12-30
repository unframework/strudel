import { EditorState } from '@codemirror/state';
import { expect, test } from 'vitest';
import { cueIdChanges, type PlayingFeed } from './playing.ts';

const submitted = 'enter4.mul(exit())';
const feed: PlayingFeed = {
  code: "enter4('#aaaa').mul(exit('#bbbb'))",
  cueInserts: [
    { from: 6, insert: "('#aaaa')" },
    { from: 16, insert: "'#bbbb'" },
  ],
  version: 1,
  locations: [],
  mounts: [],
  queryHaps: () => [],
};

const changedDoc = (doc: string, playing: PlayingFeed | null) => {
  const state = EditorState.create({ doc });
  const changes = cueIdChanges(state, playing);
  return changes === null ? null : changes.apply(state.doc).toString();
};

test('writes the minted ids into the code as submitted', () => {
  expect(changedDoc(submitted, feed)).toBe(feed.code);
});

test('leaves a doc edited since submitting alone', () => {
  expect(changedDoc('enter4.mul(exit(2))', feed)).toBeNull();
  expect(changedDoc('enter8.mul(exit())', feed)).toBeNull();
});

test('leaves a doc that already has the ids alone', () => {
  expect(changedDoc(feed.code, feed)).toBeNull();
});
