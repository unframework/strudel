import { redo, undo } from '@codemirror/commands';
import { Compartment, EditorState, type TransactionSpec } from '@codemirror/state';
import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  currentRegions,
  editHistory,
  editLog,
  getEditLogMarker,
  startGesture,
  widgetEdit,
  type EditLogMarker,
  type WidgetGesture,
} from './editLog.ts';
import { sitePlacements } from './sitePlacements.ts';
import { playing } from './playing.ts';

/** An editor without a view, evaluating every `call(…)` in its doc. */
function editor(doc: string) {
  const feed = new Compartment();
  let state = EditorState.create({ doc, extensions: [editLog, editHistory, sitePlacements, feed.of([])] });
  const dispatch = (spec: TransactionSpec) => void (state = state.update(spec).state);
  const target = {
    get state() {
      return state;
    },
    dispatch: (tr: { state: EditorState }) => void (state = tr.state),
  };

  const go = () => ({ code: state.doc.toString(), meta: getEditLogMarker(state) });
  const arrive = ({ code, meta }: { code: string; meta: EditLogMarker }) => {
    const sites = [...code.matchAll(/call\([^)]*\)/g)].map(({ index, 0: text }) => ({
      from: index,
      to: index + text.length,
      mounts: [{ type: 'test' }],
    }));
    const evaluation = { code, meta, version: 1, locations: [], sites, queryHaps: () => [] };
    dispatch({ effects: feed.reconfigure(playing(evaluation)) });
  };

  return {
    replace(before: string, after: string, gesture?: WidgetGesture) {
      const from = state.doc.toString().indexOf(before);
      dispatch({
        changes: { from, to: from + before.length, insert: after },
        annotations: gesture ? widgetEdit(gesture) : [],
      });
    },
    insert: (at: number, text: string) => dispatch({ changes: { from: at, insert: text } }),
    undo: () => undo(target),
    redo: () => redo(target),
    go,
    arrive,
    evaluate: () => arrive(go()),
    doc: () => state.doc.toString(),
    placed: () => currentRegions(state.field(sitePlacements)) ?? [],
    texts: () =>
      (currentRegions(state.field(sitePlacements)) ?? []).map((placement) => {
        if (placement === null) return null;
        assert.equal(state.sliceDoc(placement.from, placement.to), placement.revision.text);
        return placement.revision.text;
      }),
  };
}

test('sites move with edits around them, keeping their revision', () => {
  const e = editor('call(1) call(2)');
  e.evaluate();
  const [first, second] = e.placed();
  e.insert('call(1)'.length, '.x');
  e.insert(0, 'y ');

  assert.deepEqual(e.texts(), ['call(1)', 'call(2)']);
  assert.equal(e.placed()[0]!.revision, first!.revision);
  assert.equal(e.placed()[1]!.revision, second!.revision);
});

test('an edit inside a call gives it a new revision, and undo returns the old one', () => {
  const e = editor('call(1) call(2)');
  e.evaluate();
  const [first, second] = e.placed();
  e.replace('1', '3');
  const edited = e.placed()[0]!.revision;

  assert.deepEqual(e.texts(), ['call(3)', 'call(2)']);
  assert.notEqual(edited, first!.revision);
  assert.equal(e.placed()[1]!.revision, second!.revision);

  e.undo();
  assert.equal(e.placed()[0]!.revision, first!.revision);
  e.redo();
  assert.equal(e.placed()[0]!.revision, edited);
});

test('typing the old text back makes a new revision', () => {
  const e = editor('call(1)');
  e.evaluate();
  const [before] = e.placed();
  e.replace('1', '2');
  e.replace('2', '1');

  assert.deepEqual(e.texts(), ['call(1)']);
  assert.notEqual(e.placed()[0]!.revision, before!.revision);
});

test('deleting a call hides its site until undone, but pasting it back does not', () => {
  const e = editor('a call(1) b');
  e.evaluate();
  const [before] = e.placed();
  e.replace('call(1)', '');
  assert.deepEqual(e.texts(), [null]);

  e.undo();
  assert.deepEqual(e.placed(), [before]);
  e.redo();
  assert.deepEqual(e.texts(), [null]);

  e.insert(2, 'call(1)');
  assert.deepEqual(e.texts(), [null]);
});

test('replacing a whole call hides its site', () => {
  const e = editor('a call(1) b');
  e.evaluate();
  e.replace('call(1)', 'call(1)');
  assert.deepEqual(e.texts(), [null]);
});

test('undoing a cut through the edge of a call restores its site', () => {
  const e = editor('abc call(1)');
  e.evaluate();
  const [before] = e.placed();
  e.replace('bc ca', '');
  assert.deepEqual(e.texts(), ['ll(1)']);

  e.undo();
  assert.deepEqual(e.placed(), [before]);
});

test('an evaluation catches up with the edits made since its code was read', () => {
  const e = editor('call(1) call(2) call(3)');
  const source = e.go();
  e.replace('1', '4');
  e.replace('call(2) ', '');
  e.insert(0, 'x ');
  e.arrive(source);

  assert.deepEqual(e.texts(), ['call(4)', null, 'call(3)']);
  e.undo();
  e.undo();
  assert.deepEqual(e.texts(), ['call(4)', 'call(2)', 'call(3)']);
});

test('a rerun of older code follows the log from there', () => {
  const e = editor('call(1)');
  const old = e.go();
  e.replace('1', '2');
  e.evaluate();
  e.arrive(old);

  assert.deepEqual(e.texts(), ['call(2)']);
});

test('undo past the evaluation never reveals a site', () => {
  const e = editor('call(1) call(2)');
  e.evaluate();
  e.replace('call(1) ', '');
  e.evaluate();
  e.undo();

  assert.equal(e.doc(), 'call(1) call(2)');
  assert.deepEqual(e.texts(), ['call(2)']);
});

test('redo brings back a site that undoing past the evaluation removed', () => {
  const e = editor('call(1)');
  e.replace('call(1)', 'call(1) call(2)');
  e.evaluate();
  const [, second] = e.placed();
  e.undo();
  assert.equal(e.texts()[1], null);

  e.redo();
  assert.deepEqual(e.placed()[1], second);
});

test('undo past the evaluation returns revisions seen under earlier ones', () => {
  const e = editor('call(1)');
  e.evaluate();
  const [first] = e.placed();
  e.replace('1', '2', startGesture());
  const dragged = e.placed()[0]!.revision;
  e.replace('2', '23');
  e.evaluate();

  e.undo();
  assert.equal(e.placed()[0]!.revision, dragged);
  e.undo();
  assert.equal(e.placed()[0]!.revision, first!.revision);
});

test('a widget edit never shares an undo step with typing, but does with the rest of its gesture', () => {
  const e = editor('call(1)');
  const gesture = startGesture();
  e.replace('1', '2');
  e.replace('2', '3', gesture);
  e.replace('3', '4', gesture);
  e.replace('4', '5');

  e.undo();
  assert.equal(e.doc(), 'call(4)');
  e.undo();
  assert.equal(e.doc(), 'call(2)');
  e.undo();
  assert.equal(e.doc(), 'call(1)');
});

test('evaluated code from another log is placed only if the doc was loaded with it', () => {
  const elsewhere = editor('call(1)').go();
  const same = editor('call(1)');
  same.replace('1', '2');
  same.arrive(elsewhere);
  assert.deepEqual(same.texts(), ['call(2)']);

  const other = editor('call(5)');
  other.arrive(elsewhere);
  assert.deepEqual(other.texts(), []);
});
