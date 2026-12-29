// @vitest-environment happy-dom
import { afterEach, beforeEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import type { ChangeEvent } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useDebouncedInput } from './useDebouncedInput.ts';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function renderInput() {
  const hook = renderHook(() => useDebouncedInput('a', 100));
  const type = (text: string) =>
    act(() => hook.result.current.inputProps.onChange({ target: { value: text } } as ChangeEvent<HTMLInputElement>));
  return { result: hook.result, type };
}

test('starts settled on the initial value', () => {
  const { result } = renderInput();

  assert.equal(result.current.inputProps.value, 'a');
  assert.equal(result.current.value, 'a');
  assert.equal(result.current.settling, false);
});

test('shows typed text at once and settles after the delay', () => {
  const { result, type } = renderInput();

  type('ab');
  assert.equal(result.current.inputProps.value, 'ab');
  assert.equal(result.current.value, 'a');
  assert.equal(result.current.settling, true);

  act(() => vi.advanceTimersByTime(100));
  assert.equal(result.current.value, 'ab');
  assert.equal(result.current.settling, false);
});

test('restarts the delay on each keystroke', () => {
  const { result, type } = renderInput();

  type('ab');
  act(() => vi.advanceTimersByTime(60));
  type('abc');
  act(() => vi.advanceTimersByTime(60));
  assert.equal(result.current.value, 'a');

  act(() => vi.advanceTimersByTime(40));
  assert.equal(result.current.value, 'abc');
});

test('typing back to the settled value ends settling at once', () => {
  const { result, type } = renderInput();

  type('ab');
  type('a');
  assert.equal(result.current.settling, false);

  act(() => vi.advanceTimersByTime(100));
  assert.equal(result.current.value, 'a');
});
