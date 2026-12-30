// @vitest-environment happy-dom
import { afterEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { undo } from '@codemirror/commands';
import { EditorView } from '@codemirror/view';
import { cleanup, render } from '@testing-library/react';
import { createRef } from 'react';
import { CodeEditor, type CodeEditorHandle } from './CodeEditor.tsx';

afterEach(cleanup);

// happy-dom fires selectionchange synchronously, re-entering CodeMirror mid-update; browsers queue it
const dispatchEvent = document.dispatchEvent.bind(document);
document.dispatchEvent = (event) => {
  if (event.type !== 'selectionchange') return dispatchEvent(event);
  setTimeout(() => dispatchEvent(event));
  return true;
};

const content = (container: HTMLElement) => container.querySelector<HTMLElement>('.cm-content')!;

function Editor({ docKey, code, readOnly }: { docKey: string; code: string; readOnly: boolean }) {
  return (
    <div>
      <CodeEditor docKey={docKey} initialCode={code} readOnly={readOnly} onChange={() => {}} />
      <input aria-label="elsewhere" />
    </div>
  );
}

test('keeps focus while turning read-only and across the swap to the next doc', () => {
  const { container, rerender } = render(<Editor docKey="a" code="a()" readOnly={false} />);
  content(container).focus();

  rerender(<Editor docKey="a" code="a()" readOnly />);
  assert.equal(content(container).getAttribute('aria-readonly'), 'true');
  assert.equal(document.activeElement, content(container));

  rerender(<Editor docKey="b" code="b()" readOnly={false} />);
  assert.equal(content(container).textContent, 'b()');
  assert.notEqual(content(container).getAttribute('aria-readonly'), 'true');
  assert.equal(document.activeElement, content(container));
});

test('rebuilds for the next doc even when its code is the same', () => {
  const { container, rerender } = render(<Editor docKey="a" code="same()" readOnly={false} />);
  const before = content(container);
  rerender(<Editor docKey="b" code="same()" readOnly={false} />);
  assert.notEqual(content(container), before);
});

test('does not take focus back from elsewhere when the next doc arrives', () => {
  const { container, getByLabelText, rerender } = render(<Editor docKey="a" code="a()" readOnly />);
  getByLabelText('elsewhere').focus();

  rerender(<Editor docKey="b" code="b()" readOnly={false} />);
  assert.equal(document.activeElement, getByLabelText('elsewhere'));
  assert.notEqual(document.activeElement, content(container));
});

test('rewrites with inserts as an undo step of its own, reporting the change', () => {
  const ref = createRef<CodeEditorHandle>();
  const changes: string[] = [];
  const { container } = render(
    <CodeEditor docKey="a" initialCode="enter.mul(go())" onChange={(code) => changes.push(code)} ref={ref} />,
  );
  const view = EditorView.findFromDOM(content(container))!;
  view.dispatch({ changes: { from: 0, insert: 'x.' }, userEvent: 'input.type' });

  const rewritten = ref.current!.rewrite((code) => {
    assert.equal(code, 'x.enter.mul(go())');
    return [
      { at: 7, text: "('#aaaa')" },
      { at: 15, text: "'#bbbb'" },
    ];
  });
  assert.equal(rewritten, "x.enter('#aaaa').mul(go('#bbbb'))");
  assert.equal(view.state.doc.toString(), rewritten);
  assert.equal(changes.at(-1), view.state.doc.toString());

  undo(view);
  assert.equal(view.state.doc.toString(), 'x.enter.mul(go())');
});
