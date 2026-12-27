// @vitest-environment happy-dom
import { afterEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { DismissArea, SubmitArea } from './keyAreas.tsx';

afterEach(cleanup);

test('the innermost DismissArea takes Esc and outer ones skip it', () => {
  const calls: string[] = [];
  const { getByRole } = render(
    h(DismissArea, {
      onDismiss: () => calls.push('outer'),
      children: h(DismissArea, { onDismiss: () => calls.push('inner'), children: h('input') }),
    }),
  );
  fireEvent.keyDown(getByRole('textbox'), { key: 'Escape' });
  assert.deepEqual(calls, ['inner']);
});

test('the innermost SubmitArea takes Mod-Enter and plain Enter is ignored', () => {
  const calls: string[] = [];
  const { getByRole } = render(
    h(SubmitArea, {
      onSubmit: () => calls.push('outer'),
      children: h(SubmitArea, { onSubmit: () => calls.push('inner'), children: h('input') }),
    }),
  );
  fireEvent.keyDown(getByRole('textbox'), { key: 'Enter', ctrlKey: true });
  fireEvent.keyDown(getByRole('textbox'), { key: 'Enter' });
  assert.deepEqual(calls, ['inner']);
});

test('Esc and Mod-Enter reach only their own kind of area', () => {
  const calls: string[] = [];
  const { getByRole } = render(
    h(SubmitArea, {
      onSubmit: () => calls.push('submit'),
      children: h(DismissArea, { onDismiss: () => calls.push('dismiss'), children: h('input') }),
    }),
  );
  fireEvent.keyDown(getByRole('textbox'), { key: 'Enter', metaKey: true });
  fireEvent.keyDown(getByRole('textbox'), { key: 'Escape' });
  assert.deepEqual(calls, ['submit', 'dismiss']);
});

test('Esc during IME composition does not dismiss', () => {
  const calls: string[] = [];
  const { getByRole } = render(h(DismissArea, { onDismiss: () => calls.push('dismiss'), children: h('input') }));
  fireEvent.keyDown(getByRole('textbox'), { key: 'Escape', isComposing: true });
  assert.deepEqual(calls, []);
});
