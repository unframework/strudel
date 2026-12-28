// @vitest-environment happy-dom
import { afterEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { SubmitArea } from './keyAreas.tsx';

afterEach(cleanup);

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
