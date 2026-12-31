// @vitest-environment happy-dom
import { isolateHistory, undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import assert from 'node:assert/strict';
import { afterEach, test } from 'vitest';
import type { Site } from '../session/session.ts';
import { CodeEditor } from './CodeEditor.tsx';
import { ControlSiteWidget } from './controlSiteWidget.tsx';
import { loadDoc, rewrite, setPlaying, setReadOnly, useEditorView, type Source } from './editorView.ts';

afterEach(cleanup);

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

const isStale = (input: HTMLElement) => input.className.includes('opacity-40');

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
  assert.equal(isStale(control.parentElement!), false);

  await e.type('12', '13');
  assert.equal(e.controls()[0], control);
  assert.equal(isStale(control.parentElement!), true);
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
