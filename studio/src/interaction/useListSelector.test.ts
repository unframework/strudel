// @vitest-environment happy-dom
import { afterEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useListSelector } from './useListSelector.ts';

afterEach(cleanup);

const list = (...ids: string[]) => ids.map((id) => ({ id }));

function renderSelector(initial: readonly { id: string }[] | undefined) {
  return renderHook(({ items }) => useListSelector(items), { initialProps: { items: initial } });
}

test('selects the first item until something is picked', () => {
  const { result } = renderSelector(list('a', 'b'));
  assert.equal(result.current.selected?.id, 'a');

  act(() => result.current.select('b'));
  assert.equal(result.current.selected?.id, 'b');
});

test('selects nothing in an empty or missing list', () => {
  const { result, rerender } = renderSelector(undefined);
  assert.equal(result.current.selected, undefined);

  act(() => result.current.step(1));
  rerender({ items: [] });
  assert.equal(result.current.selected, undefined);
});

test('steps within the list bounds', () => {
  const { result } = renderSelector(list('a', 'b', 'c'));

  act(() => result.current.step(-1));
  assert.equal(result.current.selected?.id, 'a');

  act(() => result.current.step(1));
  act(() => result.current.step(1));
  act(() => result.current.step(1));
  assert.equal(result.current.selected?.id, 'c');
});

test('keeps a pick while it stays listed', () => {
  const { result, rerender } = renderSelector(list('a', 'b', 'c'));
  act(() => result.current.select('c'));

  rerender({ items: list('c', 'a') });
  assert.equal(result.current.selected?.id, 'c');
});

test('forgets a pick that drops out of the list', () => {
  const { result, rerender } = renderSelector(list('a', 'b'));
  act(() => result.current.select('b'));

  rerender({ items: list('a') });
  assert.equal(result.current.selected?.id, 'a');

  rerender({ items: list('a', 'b') });
  assert.equal(result.current.selected?.id, 'a');
});
