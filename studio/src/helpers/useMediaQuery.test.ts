// @vitest-environment happy-dom
import { afterEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useMediaQuery } from './useMediaQuery.ts';

afterEach(cleanup);

const { happyDOM } = window as unknown as { happyDOM: { setViewport(viewport: { width: number }): void } };

function resizeTo(width: number) {
  happyDOM.setViewport({ width });
}

test('tracks the query as the viewport crosses its breakpoint', () => {
  resizeTo(800);
  const { result } = renderHook(() => useMediaQuery('(min-width: 1024px)'));
  assert.equal(result.current, false);

  act(() => resizeTo(1280));
  assert.equal(result.current, true);

  act(() => resizeTo(600));
  assert.equal(result.current, false);
});

test('re-reads when the query itself changes', () => {
  resizeTo(800);
  const { result, rerender } = renderHook(({ query }) => useMediaQuery(query), {
    initialProps: { query: '(min-width: 1024px)' },
  });
  assert.equal(result.current, false);

  rerender({ query: '(min-width: 640px)' });
  assert.equal(result.current, true);
});
