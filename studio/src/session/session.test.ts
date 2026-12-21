import { describe, expect, it } from 'vitest';
import { InternalTransport } from '../transport/internalTransport.ts';
import { Session, type Output, type ReplState, type Runtime } from './session.ts';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

function fakeSession({ evaluating = Promise.resolve() }: { evaluating?: Promise<void> } = {}) {
  const calls: string[] = [];
  let push: (state: ReplState) => void = () => {};

  const output: Output = {
    onSchedule: () => {},
    activate: () => calls.push('activate'),
  };

  const runtime: Runtime = {
    createRepl(_transport, _output, onUpdateState) {
      push = onUpdateState;
      return {
        async evaluate(code) {
          calls.push(`evaluate ${code}`);
          push({ pending: true });
          await evaluating;
          if (code.includes('broken')) {
            push({ pending: false, error: new SyntaxError('Unexpected token') });
            return undefined;
          }
          push({ pending: false });
          return { pattern: code };
        },
        dispose() {
          calls.push('dispose');
          push({ pending: false });
        },
      };
    },
  };

  const transport = new InternalTransport({ now: () => 0, activate: () => {} });
  return { session: new Session(runtime, transport, output), calls };
}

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
