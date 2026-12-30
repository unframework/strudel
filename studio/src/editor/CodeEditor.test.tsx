// @vitest-environment happy-dom
import { afterEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { EditorView } from '@codemirror/view';
import { cleanup, render } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { CodeEditor } from './CodeEditor.tsx';
import { loadDoc, setPlaying, setReadOnly, useEditorView } from './editorView.ts';
import { playingFacet, type PlayingFeed } from './playing.ts';

afterEach(cleanup);

// happy-dom fires selectionchange synchronously, re-entering CodeMirror mid-update; browsers queue it
const dispatchEvent = document.dispatchEvent.bind(document);
document.dispatchEvent = (event) => {
  if (event.type !== 'selectionchange') return dispatchEvent(event);
  setTimeout(() => dispatchEvent(event));
  return true;
};

const content = (container: HTMLElement) => container.querySelector<HTMLElement>('.cm-content')!;

const feed: PlayingFeed = { code: 'a()', version: 1, locations: [], mounts: [], queryHaps: () => [] };

function Editor({ code, readOnly, playing = null }: { code: string; readOnly: boolean; playing?: PlayingFeed | null }) {
  const view = useEditorView(() => {});
  useLayoutEffect(() => {
    if (view !== null) loadDoc(view, code);
  }, [view, code]);
  useLayoutEffect(() => {
    if (view !== null) setReadOnly(view, readOnly);
  }, [view, readOnly]);
  useLayoutEffect(() => {
    if (view !== null) setPlaying(view, playing);
  }, [view, playing]);

  return (
    <div>
      <CodeEditor view={view} />
      <input aria-label="elsewhere" />
    </div>
  );
}

test('keeps focus while turning read-only and across loading the next doc', () => {
  const { container, rerender } = render(<Editor code="a()" readOnly={false} />);
  content(container).focus();

  rerender(<Editor code="a()" readOnly />);
  assert.equal(content(container).getAttribute('aria-readonly'), 'true');
  assert.equal(document.activeElement, content(container));

  rerender(<Editor code="b()" readOnly={false} />);
  assert.equal(content(container).textContent, 'b()');
  assert.notEqual(content(container).getAttribute('aria-readonly'), 'true');
  assert.equal(document.activeElement, content(container));
});

test('does not take focus back from elsewhere when the next doc loads', () => {
  const { getByLabelText, rerender } = render(<Editor code="a()" readOnly />);
  getByLabelText('elsewhere').focus();

  rerender(<Editor code="b()" readOnly={false} />);
  assert.equal(document.activeElement, getByLabelText('elsewhere'));
});

test('keeps the read-only and playing config across loading the next doc', () => {
  const { container, rerender } = render(<Editor code="a()" readOnly playing={feed} />);
  rerender(<Editor code="b()" readOnly playing={feed} />);

  const view = EditorView.findFromDOM(content(container))!;
  assert.equal(view.state.readOnly, true);
  assert.equal(view.state.facet(playingFacet), feed);
});
