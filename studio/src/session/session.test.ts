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
        mute() {
          calls.push('mute');
        },
      };
    },
  };

  const transport = new InternalTransport({ now: () => 0, activate: () => {} });
  return { session: new Session(runtime, transport, output), transport, calls };
}

describe('Session', () => {
  it('starts idle with the transport stopped', () => {
    const { session, transport } = fakeSession();

    expect(session.getSnapshot()).toEqual({ outputOn: false, pending: false, error: null });
    expect(transport.isRunning()).toBe(false);
  });

  it('go activates the output before evaluating, then turns output on and starts the transport', async () => {
    const { session, transport, calls } = fakeSession();

    await session.go('s("bd")');

    expect(calls).toEqual(['activate', 'evaluate s("bd")']);
    expect(session.getSnapshot()).toEqual({ outputOn: true, pending: false, error: null });
    expect(transport.isRunning()).toBe(true);
  });

  it('go activates the output synchronously, inside the user gesture', () => {
    const { session, calls } = fakeSession();

    void session.go('s("bd")');

    expect(calls[0]).toBe('activate');
  });

  it('a later go leaves the running transport alone', async () => {
    const { session, transport } = fakeSession();

    await session.go('s("bd")');
    await session.go('s("hh")');

    expect(transport.generation).toBe(1);
  });

  it('stop mutes the output and keeps the transport running', async () => {
    const { session, transport, calls } = fakeSession();

    await session.go('s("bd")');
    session.stop();

    expect(calls.at(-1)).toBe('mute');
    expect(session.getSnapshot().outputOn).toBe(false);
    expect(transport.isRunning()).toBe(true);
  });

  it('a broken edit reports the error and keeps the previous pattern playing', async () => {
    const { session } = fakeSession();

    await session.go('s("bd")');
    await session.go('s("bd" broken');

    expect(session.getSnapshot()).toEqual({ outputOn: true, pending: false, error: 'Unexpected token' });
  });

  it('a broken first go leaves output off and the transport stopped', async () => {
    const { session, transport } = fakeSession();

    await session.go('broken');

    expect(session.getSnapshot()).toMatchObject({ outputOn: false, error: 'Unexpected token' });
    expect(transport.isRunning()).toBe(false);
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

  it('stop during evaluation mutes the pattern it installs', async () => {
    const evaluating = deferred();
    const { session, calls } = fakeSession({ evaluating: evaluating.promise });

    const going = session.go('s("bd")');
    session.stop();
    evaluating.resolve();
    await going;

    expect(calls.at(-1)).toBe('mute');
    expect(session.getSnapshot()).toMatchObject({ outputOn: false, pending: false });
  });

  it('notifies subscribers on change', async () => {
    const { session } = fakeSession();
    let notified = 0;
    session.subscribe(() => notified++);

    await session.go('s("bd")');

    expect(notified).toBeGreaterThan(0);
  });
});
