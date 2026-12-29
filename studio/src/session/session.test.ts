import { describe, expect, it } from 'vitest';
import { deferred, fakeSession } from './fakeSession.ts';

describe('Session', () => {
  it('starts live and idle', () => {
    const { session } = fakeSession();

    expect(session.getSnapshot()).toEqual({ live: true, pending: false, source: null, error: null, playing: null });
  });

  it('records the source of its latest evaluation alongside its error', async () => {
    const { session } = fakeSession();

    await session.go('s("bd")', 'p1');
    await session.go('broken', 'p2');

    expect(session.getSnapshot()).toMatchObject({ source: 'p2', error: 'Unexpected token' });
  });

  it('go activates the output synchronously, inside the user gesture, before evaluating', () => {
    const { session, calls } = fakeSession();

    void session.go('s("bd")', 'p1');

    expect(calls).toEqual(['activate', 'evaluate s("bd")']);
  });

  it('stop disposes the repl and ends the session', async () => {
    const { session, calls } = fakeSession();

    await session.go('s("bd")', 'p1');
    session.stop();
    session.stop();

    expect(calls.filter((call) => call === 'dispose')).toHaveLength(1);
    expect(session.getSnapshot().live).toBe(false);
  });

  it('cannot go once stopped', async () => {
    const { session } = fakeSession();

    session.stop();

    await expect(session.go('s("bd")', 'p1')).rejects.toThrow('session is stopped');
  });

  it('a broken edit reports the error and stays live', async () => {
    const { session } = fakeSession();

    await session.go('s("bd")', 'p1');
    await session.go('s("bd" broken', 'p1');

    expect(session.getSnapshot()).toMatchObject({
      live: true,
      pending: false,
      source: 'p1',
      error: 'Unexpected token',
    });
  });

  it('keeps its last error after stopping', async () => {
    const { session } = fakeSession();

    await session.go('broken', 'p1');
    session.stop();

    expect(session.getSnapshot()).toMatchObject({
      live: false,
      pending: false,
      source: 'p1',
      error: 'Unexpected token',
    });
  });

  it('a successful go clears the previous error', async () => {
    const { session } = fakeSession();

    await session.go('broken', 'p1');
    await session.go('s("bd")', 'p1');

    expect(session.getSnapshot().error).toBeNull();
  });

  it('records what is playing with its code locations', async () => {
    const { session } = fakeSession();

    await session.go('s("bd")', 'p1');

    expect(session.getSnapshot().playing).toEqual({ source: 'p1', code: 's("bd")', locations: [{ from: 3, to: 5 }] });
  });

  it('a failed go keeps the previous pattern as playing', async () => {
    const { session } = fakeSession();

    await session.go('s("bd")', 'p1');
    await session.go('broken', 'p2');

    expect(session.getSnapshot().playing).toMatchObject({ source: 'p1', code: 's("bd")' });
  });

  it('is pending while evaluating', async () => {
    const evaluating = deferred();
    const { session } = fakeSession({ evaluating: evaluating.promise });

    const going = session.go('s("bd")', 'p1');
    expect(session.getSnapshot().pending).toBe(true);

    evaluating.resolve();
    await going;
    expect(session.getSnapshot().pending).toBe(false);
  });

  it('ignores repl updates from an evaluation that finishes after stop', async () => {
    const evaluating = deferred();
    const { session } = fakeSession({ evaluating: evaluating.promise });

    const going = session.go('broken', 'p1');
    session.stop();
    evaluating.resolve();
    await going;

    expect(session.getSnapshot()).toEqual({ live: false, pending: false, source: 'p1', error: null, playing: null });
  });

  it('notifies subscribers on change', async () => {
    const { session } = fakeSession();
    let notified = 0;
    session.subscribe(() => notified++);

    await session.go('s("bd")', 'p1');

    expect(notified).toBeGreaterThan(0);
  });
});
