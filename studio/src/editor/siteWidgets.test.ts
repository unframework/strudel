// @vitest-environment happy-dom
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import assert from 'node:assert/strict';
import { afterEach, test } from 'vitest';
import { siteWidgets } from './siteWidgets.ts';
import { playing, type PlayingFeed } from './playing.ts';

let view: EditorView | undefined;
afterEach(() => view?.destroy());

const code = 's("bd").gain(IN(12, 1))';
const knob = { from: 13, to: 22, model: { type: 'control', kind: 'cc', num: 12, align: 1 } };

const feed: PlayingFeed = { code, version: 1, locations: [], mounts: [knob], queryHaps: () => [] };

function mount(doc: string) {
  view = new EditorView({
    parent: document.body,
    state: EditorState.create({ doc, extensions: [siteWidgets, playing(feed)] }),
  });
  return view;
}

const widgets = (view: EditorView) => [...view.contentDOM.querySelectorAll<HTMLElement>('.cm-linectrl')];

const textBefore = (view: EditorView, widget: HTMLElement) => view.state.sliceDoc(0, view.posAtDOM(widget));

test('places a widget after each mounting call', () => {
  const view = mount(code);

  const [widget] = widgets(view);
  assert.equal(textBefore(view, widget), 's("bd").gain(IN(12, 1)');
  assert.equal(widget.classList.contains('cm-linectrl-stale'), false);
});

test('widgets follow edits outside their call', () => {
  const view = mount(code);
  view.dispatch({ changes: { from: 0, insert: '// x\n' } });
  view.dispatch({ changes: { from: view.state.doc.length - 1, insert: '.range(0, 2)' } });

  const [widget] = widgets(view);
  assert.equal(textBefore(view, widget), '// x\ns("bd").gain(IN(12, 1)');
  assert.equal(widget.classList.contains('cm-linectrl-stale'), false);
});

test('an edit inside the call makes its widget stale', () => {
  const view = mount(code);
  view.dispatch({ changes: { from: 16, to: 18, insert: '13' } });

  const [widget] = widgets(view);
  assert.equal(widget.classList.contains('cm-linectrl-stale'), true);
});

test('deleting the call removes its widget', () => {
  const view = mount(code);
  view.dispatch({ changes: { from: 8, to: code.length } });

  assert.deepEqual(widgets(view), []);
});

test('skips a doc that differs from the evaluated code', () => {
  const view = mount('s("bd").gain(IN(13, 1))');

  assert.deepEqual(widgets(view), []);
});

const sliderCode = 's("bd").gain(slider(0.5, 0, 2))';

function mountSlider() {
  const set: number[] = [];
  const model = { type: 'slider', min: 0, max: 2, get: () => 0.5, set: (value: number) => set.push(value) };
  const sliderFeed = { ...feed, code: sliderCode, mounts: [{ from: 13, to: 30, model }] };
  view = new EditorView({
    parent: document.body,
    state: EditorState.create({ doc: sliderCode, extensions: [siteWidgets, playing(sliderFeed)] }),
  });
  return { view, set };
}

const slider = (view: EditorView) => view.contentDOM.querySelector<HTMLInputElement>('.cm-slider')!;

function drag(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

test('dragging a slider sets its value and writes it into the call', () => {
  const { view, set } = mountSlider();
  const input = slider(view);
  assert.equal(input.value, '0.5');

  drag(input, '1.25');
  drag(input, '1.5');

  assert.deepEqual(set, [1.25, 1.5]);
  assert.equal(view.state.doc.toString(), 's("bd").gain(slider(1.5, 0, 2))');
  assert.equal(slider(view), input);
  assert.equal(input.disabled, false);
});

test('editing a slider call by hand disables it', () => {
  const { view } = mountSlider();
  view.dispatch({ changes: { from: 27, to: 28, insert: '4' } });

  assert.equal(slider(view).disabled, true);
});
