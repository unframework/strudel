import { describe, expect, it } from 'vitest';
import { deferred, fakeSession } from './fakeSession.ts';

describe('Session', () => {
  it('starts live and idle', () => {
    const { session } = fakeSession();

    expect(session.getSnapshot()).toEqual({ live: true, pending: false, lastEval: null, pattern: null });
  });

  it('a failed go records the error under its id and keeps the previous pattern', async () => {
    const { session } = fakeSession();

    await session.go('s("bd")', 'p1');
    await session.go('broken', 'p2');

    expect(session.getSnapshot()).toMatchObject({
      lastEval: { id: 'p2', error: 'Unexpected token' },
      pattern: { id: 'p1', code: 's("bd")' },
    });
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
      lastEval: { id: 'p1', error: 'Unexpected token' },
    });
  });

  it('keeps its last error after stopping', async () => {
    const { session } = fakeSession();

    await session.go('broken', 'p1');
    session.stop();

    expect(session.getSnapshot()).toMatchObject({
      live: false,
      pending: false,
      lastEval: { id: 'p1', error: 'Unexpected token' },
    });
  });

  it('a successful go clears the previous error', async () => {
    const { session } = fakeSession();

    await session.go('broken', 'p1');
    await session.go('s("bd")', 'p1');

    expect(session.getSnapshot().lastEval).toEqual({ id: 'p1', error: null });
  });

  it('records the evaluated pattern with its code locations', async () => {
    const { session } = fakeSession();

    await session.go('s("bd")', 'p1');

    expect(session.getSnapshot().pattern).toEqual({
      id: 'p1',
      code: 's("bd")',
      cueInserts: [],
      version: 1,
      locations: [{ from: 3, to: 5 }],
      mounts: [],
    });
  });

  it('each evaluation gets a new version', async () => {
    const { session } = fakeSession();

    await session.go('s("bd")', 'p1');
    await session.go('s("sd")', 'p1');

    expect(session.getSnapshot().pattern?.version).toBe(2);
  });

  it('queries the scheduled haps sounding now', () => {
    let now = 0;
    const { session, schedule } = fakeSession({ clock: { now: () => now, activate: () => {} } });
    const hap = (start: number, end: number) => ({ version: 1, start, end, locations: [] });

    schedule(hap(0.5, 1));
    schedule(hap(1, 1.5));
    now = 1;

    expect(session.queryHaps()).toEqual([hap(1, 1.5)]);
  });

  it('forgets scheduled haps on stop', () => {
    const { session, schedule } = fakeSession();

    schedule({ version: 1, start: 0, end: 1, locations: [] });
    session.stop();

    expect(session.queryHaps()).toEqual([]);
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

  it('ignores an evaluation that finishes after stop', async () => {
    const evaluating = deferred();
    const { session } = fakeSession({ evaluating: evaluating.promise });

    const going = session.go('broken', 'p1');
    session.stop();
    evaluating.resolve();
    await going;

    expect(session.getSnapshot()).toEqual({
      live: false,
      pending: false,
      lastEval: { id: 'p1', error: null },
      pattern: null,
    });
  });

  it('notifies subscribers on change', async () => {
    const { session } = fakeSession();
    let notified = 0;
    session.subscribe(() => notified++);

    await session.go('s("bd")', 'p1');

    expect(notified).toBeGreaterThan(0);
  });
});
