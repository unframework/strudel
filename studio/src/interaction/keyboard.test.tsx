// @vitest-environment happy-dom
import { afterEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { cleanup, fireEvent, render, renderHook } from '@testing-library/react';
import { SubmitArea, useKeyScope, useWindowKeymap } from './keyboard.tsx';

afterEach(cleanup);

function KeyScope({ keymap }: { keymap: Parameters<typeof useKeyScope>[0] }) {
  return <input onKeyDown={useKeyScope(keymap)} />;
}

test('the innermost SubmitArea takes Mod-Enter and plain Enter is ignored', () => {
  const calls: string[] = [];
  const { getByRole } = render(
    <SubmitArea onSubmit={() => calls.push('outer')}>
      <SubmitArea onSubmit={() => calls.push('inner')}>
        <input />
      </SubmitArea>
    </SubmitArea>,
  );
  fireEvent.keyDown(getByRole('textbox'), { key: 'Enter', ctrlKey: true });
  fireEvent.keyDown(getByRole('textbox'), { key: 'Enter' });
  assert.deepEqual(calls, ['inner']);
});

test('a key scope matches modifiers exactly', () => {
  const calls: string[] = [];
  const { getByRole } = render(<KeyScope keymap={{ arrowdown: () => calls.push('down') }} />);
  fireEvent.keyDown(getByRole('textbox'), { key: 'ArrowDown', shiftKey: true });
  fireEvent.keyDown(getByRole('textbox'), { key: 'ArrowDown' });
  assert.deepEqual(calls, ['down']);
});

test('a key scope leaves unbound keys to their default', () => {
  const { getByRole } = render(<KeyScope keymap={{ enter: undefined }} />);
  assert.equal(fireEvent.keyDown(getByRole('textbox'), { key: 'Enter' }), true);
});

test('the window keymap skips keys handled below it and keys mid-composition', () => {
  const calls: string[] = [];
  renderHook(() => useWindowKeymap({ 'Mod-p': () => calls.push('window') }));
  const { getByRole } = render(<KeyScope keymap={{ 'Mod-p': () => calls.push('scope') }} />);

  fireEvent.keyDown(getByRole('textbox'), { key: 'p', metaKey: true });
  fireEvent.keyDown(document.body, { key: 'p', metaKey: true, isComposing: true });
  fireEvent.keyDown(document.body, { key: 'p', metaKey: true });
  assert.deepEqual(calls, ['scope', 'window']);
});
