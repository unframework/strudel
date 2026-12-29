// @vitest-environment happy-dom
import { afterEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { createRef, StrictMode, useEffect, useRef } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { AutoFocus, FocusArea, useAutoFocus, type Focusable, type FocusAreaHandle } from './focusArea.tsx';
import { SubmitArea } from './keyboard.tsx';

afterEach(cleanup);

function Home({ name }: { name: string }) {
  return (
    <AutoFocus>
      <input aria-label={name} />
    </AutoFocus>
  );
}

function HomeReadyAfter({ ms, onLand }: { ms: number; onLand: () => void }) {
  const ref = useRef<Focusable>(null);
  useAutoFocus(ref);
  useEffect(() => {
    const timer = setTimeout(() => (ref.current = { focus: onLand }), ms);
    return () => clearTimeout(timer);
  }, [ms, onLand]);
  return null;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('a top-level autoFocus area lands on its home at mount, a plain one does not', () => {
  const { getByLabelText } = render(
    <div>
      <FocusArea>
        <Home name="plain" />
      </FocusArea>
      <FocusArea autoFocus>
        <Home name="auto" />
      </FocusArea>
    </div>,
  );
  assert.equal(document.activeElement, getByLabelText('auto'));
});

test('focus() lands on the home of the entered area', () => {
  const area = createRef<FocusAreaHandle>();
  const { getByLabelText } = render(
    <FocusArea ref={area}>
      <Home name="home" />
    </FocusArea>,
  );
  assert.equal(document.activeElement, document.body);

  act(() => area.current!.focus());
  assert.equal(document.activeElement, getByLabelText('home'));
  assert.ok(area.current!.hasFocus());
});

test('a nested autoFocus area is the home of the area around it', () => {
  const outer = createRef<FocusAreaHandle>();
  const { getByLabelText } = render(
    <FocusArea ref={outer}>
      <FocusArea autoFocus>
        <Home name="query" />
      </FocusArea>
      <FocusArea>
        <Home name="preview" />
      </FocusArea>
    </FocusArea>,
  );
  assert.equal(document.activeElement, document.body);

  act(() => outer.current!.focus());
  assert.equal(document.activeElement, getByLabelText('query'));
});

test('a home that mounts along with the entry still receives it', () => {
  const area = createRef<FocusAreaHandle>();
  const { getByLabelText, rerender } = render(<FocusArea ref={area}>{null}</FocusArea>);

  act(() => {
    area.current!.focus();
    rerender(
      <FocusArea ref={area}>
        <Home name="late" />
      </FocusArea>,
    );
  });
  assert.equal(document.activeElement, getByLabelText('late'));
});

test('a home remounting under an already served entry does not take focus', () => {
  const area = createRef<FocusAreaHandle>();
  const tree = (key: string) => (
    <div>
      <input aria-label="elsewhere" />
      <FocusArea ref={area}>
        <Home key={key} name={key} />
      </FocusArea>
    </div>
  );
  const { getByLabelText, rerender } = render(tree('first'));
  act(() => area.current!.focus());

  getByLabelText('elsewhere').focus();
  rerender(tree('second'));
  assert.equal(document.activeElement, getByLabelText('elsewhere'));
});

test('a home that becomes focusable a few frames later still receives the entry', async () => {
  const landed: string[] = [];
  render(
    <FocusArea autoFocus>
      <HomeReadyAfter ms={20} onLand={() => landed.push('late')} />
    </FocusArea>,
  );
  await wait(100);
  assert.deepEqual(landed, ['late']);
});

test('an entry the home misses by more than the tolerance is dropped', async () => {
  const landed: string[] = [];
  render(
    <FocusArea autoFocus>
      <HomeReadyAfter ms={80} onLand={() => landed.push('too late')} />
    </FocusArea>,
  );
  await wait(150);
  assert.deepEqual(landed, []);
});

test('a home still waiting for its ref takes the entry under StrictMode', async () => {
  const landed: string[] = [];
  render(
    <StrictMode>
      <FocusArea autoFocus>
        <HomeReadyAfter ms={20} onLand={() => landed.push('late')} />
      </FocusArea>
    </StrictMode>,
  );
  await wait(100);
  assert.deepEqual(landed, ['late']);
});

test('an entry with several homes warns and lands on one', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const area = createRef<FocusAreaHandle>();
  const { getByLabelText } = render(
    <FocusArea ref={area}>
      <Home name="first" />
      <FocusArea autoFocus>
        <Home name="nested" />
      </FocusArea>
    </FocusArea>,
  );
  act(() => area.current!.focus());
  assert.equal(document.activeElement, getByLabelText('first'));
  assert.equal(warn.mock.calls.length, 1);
  warn.mockRestore();
});

test('AutoFocus onFocus runs after landing', () => {
  const { getByRole } = render(
    <FocusArea autoFocus>
      <AutoFocus<HTMLInputElement> onFocus={(input) => input.select()}>
        <input defaultValue="query" />
      </AutoFocus>
    </FocusArea>,
  );
  const input = getByRole('textbox') as HTMLInputElement;
  assert.equal(document.activeElement, input);
  assert.deepEqual([input.selectionStart, input.selectionEnd], [0, 5]);
});

test('outside any area a home focuses on mount', () => {
  const { getByLabelText } = render(<Home name="bare" />);
  assert.equal(document.activeElement, getByLabelText('bare'));
});

test('the innermost FocusArea with onDismiss takes Esc', () => {
  const calls: string[] = [];
  const { getByRole } = render(
    <FocusArea onDismiss={() => calls.push('outer')}>
      <FocusArea onDismiss={() => calls.push('inner')}>
        <FocusArea>
          <input />
        </FocusArea>
      </FocusArea>
    </FocusArea>,
  );
  fireEvent.keyDown(getByRole('textbox'), { key: 'Escape' });
  assert.deepEqual(calls, ['inner']);
});

test('Esc and Mod-Enter reach only their own kind of area', () => {
  const calls: string[] = [];
  const { getByRole } = render(
    <SubmitArea onSubmit={() => calls.push('submit')}>
      <FocusArea onDismiss={() => calls.push('dismiss')}>
        <input />
      </FocusArea>
    </SubmitArea>,
  );
  fireEvent.keyDown(getByRole('textbox'), { key: 'Enter', metaKey: true });
  fireEvent.keyDown(getByRole('textbox'), { key: 'Escape' });
  assert.deepEqual(calls, ['submit', 'dismiss']);
});

test('Esc during IME composition does not dismiss', () => {
  const calls: string[] = [];
  const { getByRole } = render(
    <FocusArea onDismiss={() => calls.push('dismiss')}>
      <input />
    </FocusArea>,
  );
  fireEvent.keyDown(getByRole('textbox'), { key: 'Escape', isComposing: true });
  assert.deepEqual(calls, []);
});
