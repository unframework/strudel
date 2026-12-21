import { describe, expect, it } from 'vitest';
import { Session, type Clock, type Output, type ReplState, type Runtime } from './session.ts';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

function fakeSession({ evaluating = Promise.resolve() }: { evaluating?: Promise<void> } = {}) {
  const calls: string[] = [];
  let push: (state: ReplState) => void = () => {};
  let started = false;

  const clock: Clock = { now: () => 0, activate: () => {} };
  const output: Output = {
    onSchedule: () => {},
    activate: () => calls.push('activate'),
  };

  const runtime: Runtime = {
    createRepl(_clock, _output, onUpdateState) {
      push = onUpdateState;
      return {
        async evaluate(code) {
          calls.push(`evaluate ${code}`);
          push({ started, pending: true });
          await evaluating;
          if (code.includes('broken')) {
            push({ started, pending: false, error: new SyntaxError('Unexpected token') });
            return undefined;
          }
          started = true;
          push({ started, pending: false });
          return { pattern: code };
        },
        stop() {
          calls.push('stop');
          started = false;
          push({ started, pending: false });
        },
      };
    },
  };

  return { session: new Session(runtime, clock, output), calls };
}

describe('Session', () => {
  it('starts idle', () => {
    const { session } = fakeSession();
    expect(session.getSnapshot()).toEqual({ transportRunning: false, outputOn: false, pending: false, error: null });
  });

  it('go activates the output before evaluating, and turns transport and output on', async () => {
    const { session, calls } = fakeSession();

    await session.go('s("bd")');

    expect(calls).toEqual(['activate', 'evaluate s("bd")']);
    expect(session.getSnapshot()).toEqual({ transportRunning: true, outputOn: true, pending: false, error: null });
  });

  it('go activates the output synchronously, inside the user gesture', () => {
    const { session, calls } = fakeSession();

    void session.go('s("bd")');

    expect(calls[0]).toBe('activate');
  });

  it('stop turns transport and output off', async () => {
    const { session } = fakeSession();

    await session.go('s("bd")');
    session.stop();

    expect(session.getSnapshot()).toMatchObject({ transportRunning: false, outputOn: false });
  });

  it('a broken edit reports the error and keeps the previous pattern playing', async () => {
    const { session } = fakeSession();

    await session.go('s("bd")');
    await session.go('s("bd" broken');

    expect(session.getSnapshot()).toEqual({
      transportRunning: true,
      outputOn: true,
      pending: false,
      error: 'Unexpected token',
    });
  });

  it('a broken first go leaves output off', async () => {
    const { session } = fakeSession();

    await session.go('broken');

    expect(session.getSnapshot()).toMatchObject({
      transportRunning: false,
      outputOn: false,
      error: 'Unexpected token',
    });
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

  it('stop during evaluation cancels the pending go', async () => {
    const evaluating = deferred();
    const { session } = fakeSession({ evaluating: evaluating.promise });

    const going = session.go('s("bd")');
    session.stop();
    evaluating.resolve();
    await going;

    expect(session.getSnapshot()).toMatchObject({ transportRunning: false, outputOn: false, pending: false });
  });

  it('notifies subscribers on change', async () => {
    const { session } = fakeSession();
    let notified = 0;
    session.subscribe(() => notified++);

    await session.go('s("bd")');

    expect(notified).toBeGreaterThan(0);
  });
});
