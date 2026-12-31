// @vitest-environment happy-dom
import { isolateHistory, undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import assert from 'node:assert/strict';
import { afterEach, test, vi } from 'vitest';
import type { Site } from '../session/session.ts';
import { CodeEditor } from './CodeEditor.tsx';
import { ControlSiteWidget } from './controlSiteWidget.tsx';
import { snap } from './sliderSiteWidget.tsx';
import { loadDoc, rewrite, setPlaying, setReadOnly, useEditorView, type Source } from './editorView.ts';

afterEach(cleanup);

// happy-dom fires this in the middle of editor updates, browsers after them
window.addEventListener('selectionchange', (event) => event.stopImmediatePropagation(), true);

let version = 0;

const slider = (value: number, min = 0, max = 1) => {
  let current = value;
  return { type: 'slider', min, max, step: undefined, get: () => current, set: (next: number) => (current = next) };
};

function mountEditor(code: string) {
  let view!: EditorView;
  function Editor() {
    const current = useEditorView(() => {});
    if (current !== null) view = current;
    return <CodeEditor view={current} />;
  }
  const { container } = render(<Editor />);
  act(() => {
    loadDoc(view, code);
    setReadOnly(view, false);
  });

  const go = () => rewrite(view, () => []);
  const arrive = async (source: Source, ...sites: [text: string, ...mounts: Site['mounts']][]) => {
    const feed = {
      ...source,
      version: ++version,
      locations: [],
      sites: sites.map(([text, ...mounts]) => {
        const from = source.code.indexOf(text);
        return { from, to: from + text.length, mounts };
      }),
      queryHaps: () => [],
    };
    await act(async () => setPlaying(view, feed));
  };

  return {
    view,
    go,
    arrive,
    inputs: () => [...container.querySelectorAll<HTMLInputElement>('input[type=range]')],
    controls: () => [...container.querySelectorAll<HTMLElement>('.cm-linectrl')],
    doc: () => view.state.doc.toString(),
    drag: (value: string, i = 0) =>
      act(async () => {
        fireEvent.input(container.querySelectorAll('input[type=range]')[i], { target: { value } });
      }),
    type: (before: string, after: string) =>
      act(async () => {
        const from = view.state.doc.toString().indexOf(before);
        view.dispatch({
          changes: { from, to: from + before.length, insert: after },
          annotations: isolateHistory.of('full'),
        });
      }),
    undo: () => act(async () => void undo(view)),
  };
}

const isStale = (element: HTMLElement) => element.closest('.opacity-40') !== null;

test('dragging writes the value into the call and applies it to every mount', async () => {
  const e = mountEditor('s("bd").gain(slider(0.5, 0, 2))');
  const mounts = [slider(0.5, 0, 2), slider(0.5, 0, 2)];
  await e.arrive(e.go(), ['slider(0.5, 0, 2)', ...mounts]);
  const [input] = e.inputs();
  assert.equal(input.value, '0.5');

  await e.drag('1.25');
  await e.drag('1.5');

  assert.equal(e.doc(), 's("bd").gain(slider(1.5, 0, 2))');
  assert.deepEqual(
    mounts.map((mount) => mount.get()),
    [1.5, 1.5],
  );
  assert.deepEqual(e.inputs(), [input]);
  assert.equal(input.value, '1.5');
  assert.equal(isStale(input), false);

  await e.undo();
  assert.equal(e.doc(), 's("bd").gain(slider(0.5, 0, 2))');
  assert.equal(mounts[0].get(), 0.5);
  assert.equal(input.value, '0.5');
});

test('a slider sits before its call, clear of the text that dragging changes', async () => {
  const e = mountEditor('gain(slider(0.5))');
  await e.arrive(e.go(), ['slider(0.5)', slider(0.5)]);
  const [input] = e.inputs();
  const textBefore = () => {
    const range = document.createRange();
    range.setStart(input.closest('.cm-line')!, 0);
    range.setEndBefore(input);
    return range.toString();
  };
  assert.equal(textBefore(), 'gain(');

  await e.drag('0.512');
  assert.deepEqual([e.doc(), textBefore()], ['gain(slider(0.512))', 'gain(']);

  await e.type('gain(', 'gain(2, ');
  assert.equal(textBefore(), 'gain(2, ');
});

const focus = (view: EditorView) =>
  act(async () => {
    view.focus();
    // the editor reports focus by itself only after a timeout
    view.dispatch({ selection: view.state.selection });
  });

const press = (view: EditorView, key: string, shiftKey = false) =>
  act(async () => void fireEvent.keyDown(view.contentDOM, { key, altKey: true, shiftKey }));

function dragger(input: HTMLInputElement, width = 100) {
  const bar = input.parentElement!;
  Object.defineProperty(bar, 'clientWidth', { value: width });
  const fire = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', clientX: number, shiftKey = false) =>
    act(async () => void fireEvent[type](bar, { pointerId: 1, button: 0, clientX, shiftKey }));
  return {
    down: (x: number) => fire('pointerDown', x),
    move: (x: number, shiftKey?: boolean) => fire('pointerMove', x, shiftKey),
    up: (x: number) => fire('pointerUp', x),
  };
}

test('a drag moves the value from where it was, finely with shift, and turns around at the ends at once', async () => {
  const e = mountEditor('slider(0.5)');
  await e.arrive(e.go(), ['slider(0.5)', slider(0.5)]);
  const pointer = dragger(e.inputs()[0]);

  await pointer.down(90);
  assert.equal(e.doc(), 'slider(0.5)');
  await pointer.move(100);
  assert.equal(e.doc(), 'slider(0.6)');
  await pointer.move(110, true);
  assert.equal(e.doc(), 'slider(0.61)');
  await pointer.move(300);
  assert.equal(e.doc(), 'slider(1)');
  await pointer.move(290);
  assert.equal(e.doc(), 'slider(0.9)');
  await pointer.up(290);
  await pointer.move(200);
  assert.equal(e.doc(), 'slider(0.9)');
});

test('each drag is one undo step, however slow', async (t) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  t.onTestFinished(() => void vi.useRealTimers());
  const e = mountEditor('slider(0.511)');
  await e.arrive(e.go(), ['slider(0.511)', slider(0.511)]);
  const pointer = dragger(e.inputs()[0], 1000);

  await pointer.down(0);
  await pointer.move(100);
  vi.advanceTimersByTime(2000);
  await pointer.move(101);
  await pointer.up(101);
  await pointer.down(0);
  await pointer.move(100);
  await pointer.up(100);
  assert.equal(e.doc(), 'slider(0.712)');

  await e.undo();
  assert.equal(e.doc(), 'slider(0.612)');
  await e.undo();
  assert.equal(e.doc(), 'slider(0.511)');
});

test('escape puts the value back as it was written and ends the drag', async () => {
  const e = mountEditor('slider(0.50)');
  const mount = slider(0.5);
  await e.arrive(e.go(), ['slider(0.50)', mount]);
  const pointer = dragger(e.inputs()[0]);
  await pointer.down(0);
  await pointer.move(20);
  assert.equal(mount.get(), 0.7);

  await act(async () => void fireEvent.keyDown(document.body, { key: 'Escape' }));
  await pointer.move(40);
  assert.deepEqual([e.doc(), mount.get()], ['slider(0.50)', 0.5]);
});

test('alt-up and alt-down nudge the slider nearest to the caret on its line, and move other lines', async () => {
  const code = 'a(slider(0.5)).b(slider(200, 0, 2000))\nother';
  const e = mountEditor(code);
  await e.arrive(e.go(), ['slider(0.5)', slider(0.5)], ['slider(200, 0, 2000)', slider(200, 0, 2000)]);
  await focus(e.view);

  await press(e.view, 'ArrowUp');
  await press(e.view, 'ArrowDown', true);
  assert.equal(e.doc(), 'a(slider(0.518)).b(slider(200, 0, 2000))\nother');

  act(() => e.view.dispatch({ selection: { anchor: e.doc().indexOf('200,') } }));
  await press(e.view, 'ArrowUp');
  assert.equal(e.doc(), 'a(slider(0.518)).b(slider(240, 0, 2000))\nother');

  act(() => e.view.dispatch({ selection: { anchor: e.doc().length } }));
  await press(e.view, 'ArrowUp');
  assert.equal(e.doc(), 'other\na(slider(0.518)).b(slider(240, 0, 2000))');
});

test('caret focus goes to the nearest widget, and ends when the caret leaves or the editor blurs', async () => {
  const e = mountEditor('a(IN(1)).b(slider(0.5))\nother');
  const control = { type: 'control', kind: 'cc', num: 1, align: 1 };
  await e.arrive(e.go(), ['IN(1)', control], ['slider(0.5)', slider(0.5)]);
  const isHighlighted = () => e.inputs()[0].closest('.text-slider-fill') !== null;
  const moveCaret = (anchor: number) => act(async () => e.view.dispatch({ selection: { anchor } }));
  assert.equal(isHighlighted(), false);

  await focus(e.view);
  assert.equal(isHighlighted(), false);
  await moveCaret(e.doc().indexOf('slider'));
  assert.equal(isHighlighted(), true);
  await moveCaret(e.doc().length);
  assert.equal(isHighlighted(), false);

  await moveCaret(e.doc().indexOf('slider'));
  await act(async () => e.view.contentDOM.blur());
  await vi.waitFor(() => assert.equal(isHighlighted(), false));
});

test('caret focus moves on when the slider that has it is deleted', async () => {
  const e = mountEditor('slider(0.5) slider(0.3)');
  await e.arrive(e.go(), ['slider(0.5)', slider(0.5)], ['slider(0.3)', slider(0.3)]);
  await focus(e.view);
  await press(e.view, 'ArrowUp');
  assert.equal(e.doc(), 'slider(0.52) slider(0.3)');

  await e.type('slider(0.52) ', '');
  await press(e.view, 'ArrowUp');
  assert.equal(e.doc(), 'slider(0.32)');
});

test('destroying the editor ends the widgets of its evaluation', async () => {
  const e = mountEditor('slider(0.5)');
  const mount = slider(0.5);
  await e.arrive(e.go(), ['slider(0.5)', mount]);
  const pointer = dragger(e.inputs()[0]);
  await pointer.down(0);
  await act(async () => e.view.destroy());
  await pointer.move(20);
  assert.equal(mount.get(), 0.5);
});

test('snaps to the step of the call, or else to a round one', () => {
  assert.equal(snap(0.123456, { min: 0, max: 1 }), 0.123);
  assert.equal(snap(8123.4, { min: 20, max: 20000 }), 8120);
  assert.equal(snap(62.7, { min: 0, max: 127, step: 1 }), 63);
  assert.equal(snap(0.3, { min: -1, max: 1, step: 0.1 }), 0.3);
});

test('typing a value stays silent until it is undone or the slider is dragged on from it', async () => {
  const e = mountEditor('slider(0.5)');
  const mount = slider(0.5);
  await e.arrive(e.go(), ['slider(0.5)', mount]);
  const [input] = e.inputs();

  await e.type('0.5', '0.9');
  assert.deepEqual([mount.get(), input.value, isStale(input), input.disabled], [0.5, '0.9', true, false]);

  await e.undo();
  assert.deepEqual([mount.get(), input.value, isStale(input)], [0.5, '0.5', false]);

  await e.type('0.5', '0.9');
  await e.drag('0.8');
  assert.deepEqual([e.doc(), mount.get(), isStale(input)], ['slider(0.8)', 0.8, false]);
});

test('undo across evaluations applies only finished values', async () => {
  const e = mountEditor('slider(0.5)');
  await e.arrive(e.go(), ['slider(0.5)', slider(0.5)]);
  await e.drag('0.7');
  await e.type('0.7', '0.71');
  await e.type('0.71', '0.712');
  const mount = slider(0.712);
  await e.arrive(e.go(), ['slider(0.712)', mount]);

  const heard: [string, number][] = [];
  for (let i = 0; i < 3; i++) {
    await e.undo();
    heard.push([e.doc(), mount.get()]);
  }
  assert.deepEqual(heard, [
    ['slider(0.71)', 0.712],
    ['slider(0.7)', 0.7],
    ['slider(0.5)', 0.5],
  ]);
});

test('a drag followed by typing while an evaluation is pending carries over to it', async () => {
  const e = mountEditor('slider(0.5)');
  await e.arrive(e.go(), ['slider(0.5)', slider(0.5)]);
  const source = e.go();
  await e.drag('0.7');
  await e.type('0.7', '0.75');
  const mount = slider(0.5);
  await e.arrive(source, ['slider(0.5)', mount]);

  assert.deepEqual([mount.get(), e.inputs()[0].value, isStale(e.inputs()[0])], [0.7, '0.75', true]);
});

test('locks a slider whose text it cannot write, or whose range is not the running one', async () => {
  const e = mountEditor('slider(0.5*2) slider(0.5, 0, 2)');
  const computed = slider(1);
  await e.arrive(e.go(), ['slider(0.5*2)', computed], ['slider(0.5, 0, 2)', slider(0.5, 0, 2)]);
  assert.deepEqual(
    e.inputs().map((input) => [input.disabled, isStale(input)]),
    [
      [true, false],
      [false, false],
    ],
  );

  await e.type('0, 2', '0, 4');
  assert.deepEqual([e.inputs()[1].disabled, isStale(e.inputs()[1])], [true, true]);
});

test('a deleted call takes its slider along, and undo brings it back with the value', async () => {
  const e = mountEditor('x slider(0.5) y');
  const mount = slider(0.5);
  await e.arrive(e.go(), ['slider(0.5)', mount]);
  await e.drag('0.7');
  await e.type('slider(0.7)', '');
  assert.deepEqual(e.inputs(), []);

  await e.undo();
  assert.deepEqual([e.inputs()[0].value, mount.get()], ['0.7', 0.7]);
});

test('stopping and loading another doc remove the widgets', async () => {
  const e = mountEditor('slider(0.5)');
  const source = e.go();
  await e.arrive(source, ['slider(0.5)', slider(0.5)]);
  await act(async () => setPlaying(e.view, null));
  assert.deepEqual(e.inputs(), []);

  await e.arrive(source, ['slider(0.5)', slider(0.5)]);
  assert.equal(e.inputs().length, 1);
  await act(async () => loadDoc(e.view, 'other()'));
  assert.deepEqual(e.inputs(), []);
});

test('a control shows once per call however often it ran, and greys out while the call is edited', async () => {
  const e = mountEditor('gain(IN(12, 1))');
  const knob = { type: 'control', kind: 'cc', num: 12, align: 1 };
  await e.arrive(e.go(), ['IN(12, 1)', knob, { ...knob }]);
  assert.equal(e.controls().length, 1);
  const [control] = e.controls();
  assert.equal(isStale(control), false);

  await e.type('12', '13');
  assert.equal(e.controls()[0], control);
  assert.equal(isStale(control), true);
});

test('a plot follows its own call only, and greys out while its options are edited', async () => {
  const e = mountEditor('sine.slow(2)._plot() // x');
  const plot = { type: 'plot', width: 100, height: 20, draw: () => {} };
  await e.arrive(e.go(), ['_plot()', plot]);
  const canvas = e.view.dom.querySelector('canvas')!;
  assert.equal(canvas.style.width, '100px');

  await e.type('slow(2)', 'slow(3)');
  assert.equal(e.view.dom.querySelector('canvas'), canvas);
  assert.equal(isStale(canvas), false);

  await e.type('()', '({ cycles: 2 })');
  assert.equal(isStale(canvas), true);
});

test('a plot shows after its call, and takes the caret focus from a slider further away', async () => {
  const e = mountEditor('sine.slow(slider(0.5))._plot()');
  const plot = { type: 'plot', width: 100, height: 20, draw: () => {} };
  const mount = slider(0.5);
  await e.arrive(e.go(), ['slider(0.5)', mount], ['_plot()', plot]);
  assert.equal(e.view.posAtDOM(e.view.dom.querySelector('canvas')!), e.doc().length);

  await act(async () => e.view.dispatch({ selection: { anchor: e.view.state.doc.length } }));
  await focus(e.view);
  await press(e.view, 'ArrowUp');
  assert.equal(mount.get(), 0.5);
});

test('a harmony shows at the end of the line its call ends on', async () => {
  const e = mountEditor('note("c4")._harmony().gain(1)\ns("bd")');
  const scales = [{ name: 'C:major', degrees: [{ degree: 0, sounding: true }], missing: [6] }];
  const harmony = { used: new Set([0, 6]), sounding: new Set([0]), scales };
  const mount = { type: 'harmony', read: () => harmony };
  await e.arrive(e.go(), ['_harmony()', mount]);

  const row = e.view.dom.querySelector<HTMLElement>('[aria-label=harmony]')!;
  assert.match(row.textContent!, /C:major0−G♭$/);
  assert.equal(e.view.posAtDOM(row), e.view.state.doc.line(1).to);

  await e.type('.gain(1)', '');
  assert.equal(e.view.dom.querySelector('[aria-label=harmony]'), row);
});

test('a learned number goes into the call, keeping its other arguments', () => {
  const edits: string[] = [];
  const control = new ControlSiteWidget({
    mounts: [{ type: 'control', kind: 'cc', num: 12, align: 1 }],
    initialRevision: { text: 'IN(12, 1)' },
    onEdit: (text) => {
      edits.push(text);
      return null;
    },
    signal: new AbortController().signal,
  });
  control.learn(7);

  assert.deepEqual(edits, ['IN(7, 1)']);
});
