// @vitest-environment happy-dom
import { afterEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { useState } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { FocusArea } from '../interaction/focusArea.tsx';
import { ToggledTextField } from './ToggledTextField.tsx';

afterEach(cleanup);

function renderField({ onDone = () => {}, onDismiss = () => {} } = {}) {
  const stored = { enabled: false, text: '' };

  function Field() {
    const [value, setValue] = useState(stored);
    Object.assign(stored, value);
    return (
      <ToggledTextField
        label="use custom"
        textLabel="custom"
        placeholder="default"
        enabled={value.enabled}
        text={value.text}
        onEnabledChange={(enabled) => setValue((value) => ({ ...value, enabled }))}
        onTextChange={(text) => setValue((value) => ({ ...value, text }))}
        onDone={onDone}
      />
    );
  }

  const { getByRole, getByLabelText } = render(
    <FocusArea onDismiss={onDismiss}>
      <Field />
    </FocusArea>,
  );
  return { stored, checkbox: getByRole('checkbox'), input: getByLabelText('custom') as HTMLInputElement };
}

test('keeps the text while unchecked', () => {
  const { stored, checkbox, input } = renderField();

  fireEvent.change(input, { target: { value: ' ws://rig:8080 ' } });
  fireEvent.blur(input);
  assert.deepEqual(stored, { enabled: false, text: 'ws://rig:8080' });
  assert.equal(input.value, 'ws://rig:8080');

  fireEvent.click(checkbox);
  assert.deepEqual(stored, { enabled: true, text: 'ws://rig:8080' });
  fireEvent.click(checkbox);
  assert.deepEqual(stored, { enabled: false, text: 'ws://rig:8080' });
});

test('Enter commits the draft, Esc reverts it before dismissing', () => {
  let dismissed = 0;
  const { stored, input } = renderField({ onDismiss: () => dismissed++ });

  fireEvent.change(input, { target: { value: 'ws://a' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  assert.equal(stored.text, 'ws://a');

  fireEvent.change(input, { target: { value: 'ws://b' } });
  fireEvent.keyDown(input, { key: 'Escape' });
  assert.equal(input.value, 'ws://a');
  assert.equal(dismissed, 0);

  fireEvent.keyDown(input, { key: 'Escape' });
  assert.equal(dismissed, 1);
  assert.equal(stored.text, 'ws://a');
});

test('Mod-Enter commits the draft and is done, plain Enter only commits', () => {
  let done = 0;
  const { stored, input } = renderField({ onDone: () => done++ });

  fireEvent.change(input, { target: { value: 'ws://a' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  assert.equal(done, 0);

  fireEvent.change(input, { target: { value: 'ws://b' } });
  fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true });
  assert.equal(done, 1);
  assert.equal(stored.text, 'ws://b');
});
