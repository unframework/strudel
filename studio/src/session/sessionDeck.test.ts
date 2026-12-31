import { describe, expect, it } from 'vitest';
import { fakeSession, silentOutput } from './fakeSession.ts';
import { SessionDeck } from './sessionDeck.ts';

function fakeDeck() {
  let created = 0;
  const deck = new SessionDeck(silentOutput, () => {
    created++;
    return fakeSession().session;
  });
  return { deck, created: () => created };
}

describe('SessionDeck', () => {
  it('starts without a session', () => {
    const { deck } = fakeDeck();

    expect(deck.getSnapshot()).toBeNull();
  });

  it('go creates a live session', async () => {
    const { deck } = fakeDeck();

    await deck.go('s("bd")', 'p1');

    expect(deck.getSnapshot()?.getSnapshot()).toMatchObject({ live: true, pending: false, pattern: { meta: 'p1' } });
  });

  it('go re-evaluates into the live session', async () => {
    const { deck, created } = fakeDeck();

    await deck.go('s("bd")', 'p1');
    const session = deck.getSnapshot();
    await deck.go('s("hh")', 'p1');

    expect(created()).toBe(1);
    expect(deck.getSnapshot()).toBe(session);
  });

  it('go after stop starts a fresh session', async () => {
    const { deck, created } = fakeDeck();

    await deck.go('s("bd")', 'p1');
    deck.stop();
    await deck.go('s("bd")', 'p1');

    expect(created()).toBe(2);
    expect(deck.getSnapshot()?.getSnapshot().live).toBe(true);
  });

  it('a failed first go stops the new session and keeps its error', async () => {
    const { deck } = fakeDeck();

    await deck.go('broken', 'p1');

    expect(deck.getSnapshot()?.getSnapshot()).toEqual({
      live: false,
      pending: false,
      lastEval: { meta: 'p1', error: 'Unexpected token' },
      pattern: null,
    });
  });

  it('a failed go keeps a running session live', async () => {
    const { deck } = fakeDeck();

    await deck.go('s("bd")', 'p1');
    await deck.go('broken', 'p1');

    expect(deck.getSnapshot()?.getSnapshot().live).toBe(true);
  });

  it('stop without a session does nothing', () => {
    const { deck } = fakeDeck();

    deck.stop();

    expect(deck.getSnapshot()).toBeNull();
  });

  it('notifies when it switches sessions', async () => {
    const { deck } = fakeDeck();
    let notified = 0;
    deck.subscribe(() => notified++);

    await deck.go('s("bd")', 'p1');
    await deck.go('s("hh")', 'p1');

    expect(notified).toBe(1);
  });
});
