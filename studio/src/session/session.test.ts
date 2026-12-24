import { describe, expect, it } from 'vitest';
import { deferred, fakeSession } from './fakeSession.ts';

describe('Session', () => {
  it('starts live and idle', () => {
    const { session } = fakeSession();

    expect(session.getSnapshot()).toEqual({ live: true, pending: false, error: null });
  });

  it('go activates the output synchronously, inside the user gesture, before evaluating', () => {
    const { session, calls } = fakeSession();

    void session.go('s("bd")');

    expect(calls).toEqual(['activate', 'evaluate s("bd")']);
  });

  it('stop disposes the repl and ends the session', async () => {
    const { session, calls } = fakeSession();

    await session.go('s("bd")');
    session.stop();
    session.stop();

    expect(calls.filter((call) => call === 'dispose')).toHaveLength(1);
    expect(session.getSnapshot().live).toBe(false);
  });

  it('cannot go once stopped', async () => {
    const { session } = fakeSession();

    session.stop();

    await expect(session.go('s("bd")')).rejects.toThrow('session is stopped');
  });

  it('a broken edit reports the error and stays live', async () => {
    const { session } = fakeSession();

    await session.go('s("bd")');
    await session.go('s("bd" broken');

    expect(session.getSnapshot()).toEqual({ live: true, pending: false, error: 'Unexpected token' });
  });

  it('keeps its last error after stopping', async () => {
    const { session } = fakeSession();

    await session.go('broken');
    session.stop();

    expect(session.getSnapshot()).toEqual({ live: false, pending: false, error: 'Unexpected token' });
  });

  it('a successful go clears the previous error', async () => {
    const { session } = fakeSession();

    await session.go('broken');
    await session.go('s("bd")');

    expect(session.getSnapshot().error).toBeNull();
  });

  it('is pending while evaluating', async () => {
    const evaluating = deferred();
    const { session } = fakeSession({ evaluating: evaluating.promise });

    const going = session.go('s("bd")');
    expect(session.getSnapshot().pending).toBe(true);

    evaluating.resolve();
    await going;
    expect(session.getSnapshot().pending).toBe(false);
  });

  it('ignores repl updates from an evaluation that finishes after stop', async () => {
    const evaluating = deferred();
    const { session } = fakeSession({ evaluating: evaluating.promise });

    const going = session.go('broken');
    session.stop();
    evaluating.resolve();
    await going;

    expect(session.getSnapshot()).toEqual({ live: false, pending: false, error: null });
  });

  it('notifies subscribers on change', async () => {
    const { session } = fakeSession();
    let notified = 0;
    session.subscribe(() => notified++);

    await session.go('s("bd")');

    expect(notified).toBeGreaterThan(0);
  });
});
