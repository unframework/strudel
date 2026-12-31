// @vitest-environment happy-dom
import { afterEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { bootedFakeDeck, failedBoot } from './fakeSession.ts';
import type { SessionDeck } from './sessionDeck.ts';
import { SessionDeckProvider, useDeck, useSessionState } from './SessionDeckProvider.tsx';

afterEach(cleanup);

function renderDeck(boot: Promise<SessionDeck>) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SessionDeckProvider boot={boot}>{children}</SessionDeckProvider>
  );
  return renderHook(() => ({ deck: useDeck(), session: useSessionState() }), { wrapper });
}

test('play and stop throw while booting', () => {
  const { result } = renderDeck(new Promise(() => {}));

  assert.equal(result.current.deck.isReady, false);
  assert.throws(() => result.current.deck.play('s("bd")', 'p1'));
  assert.throws(() => result.current.deck.stop());
});

test('reports a failed boot', async () => {
  const { result } = renderDeck(failedBoot('no samples'));
  await act(async () => {});

  assert.equal(result.current.deck.isReady, false);
  assert.equal(result.current.deck.bootError?.message, 'no samples');
});

test('session state follows play and stop, with the transport while there is a session', async () => {
  const { result } = renderDeck(bootedFakeDeck());
  await act(async () => {});
  assert.equal(result.current.deck.isReady, true);
  assert.equal(result.current.session.live, false);
  assert.equal(result.current.session.transport, null);

  await act(() => result.current.deck.play('s("bd")', 'p1'));
  assert.equal(result.current.session.live, true);
  assert.equal(result.current.session.pattern?.meta, 'p1');
  assert.notEqual(result.current.session.transport, null);

  act(() => result.current.deck.stop());
  assert.equal(result.current.session.live, false);
});
