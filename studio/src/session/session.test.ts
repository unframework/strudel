import { describe, expect, it } from 'vitest';
import { Session, type Engine, type ReplState } from './session.ts';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

function fakeEngine({ boot = Promise.resolve() }: { boot?: Promise<void> } = {}) {
  const calls: string[] = [];
  let push: (state: ReplState) => void = () => {};
  let started = false;

  const engine: Engine = {
    boot: () => boot,
    createRepl(onUpdateState) {
      push = onUpdateState;
      return {
        async evaluate(code) {
          calls.push(`evaluate ${code}`);
          push({ started, pending: true });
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
  return { engine, calls };
}

describe('Session', () => {
  it('starts idle', () => {
    const session = new Session(fakeEngine().engine);
    expect(session.getSnapshot()).toEqual({ transportRunning: false, outputOn: false, pending: false, error: null });
  });

  it('go evaluates and turns transport and output on', async () => {
    const { engine, calls } = fakeEngine();
    const session = new Session(engine);

    await session.go('s("bd")');

    expect(calls).toEqual(['evaluate s("bd")']);
    expect(session.getSnapshot()).toEqual({ transportRunning: true, outputOn: true, pending: false, error: null });
  });

  it('stop turns transport and output off', async () => {
    const { engine } = fakeEngine();
    const session = new Session(engine);

    await session.go('s("bd")');
    session.stop();

    expect(session.getSnapshot()).toMatchObject({ transportRunning: false, outputOn: false });
  });

  it('a broken edit reports the error and keeps the previous pattern playing', async () => {
    const { engine } = fakeEngine();
    const session = new Session(engine);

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
    const session = new Session(fakeEngine().engine);

    await session.go('broken');

    expect(session.getSnapshot()).toMatchObject({
      transportRunning: false,
      outputOn: false,
      error: 'Unexpected token',
    });
  });

  it('a successful go clears the previous error', async () => {
    const session = new Session(fakeEngine().engine);

    await session.go('broken');
    await session.go('s("bd")');

    expect(session.getSnapshot().error).toBeNull();
  });

  it('is pending while the engine boots', async () => {
    const boot = deferred();
    const session = new Session(fakeEngine({ boot: boot.promise }).engine);

    const going = session.go('s("bd")');
    expect(session.getSnapshot().pending).toBe(true);

    boot.resolve();
    await going;
    expect(session.getSnapshot().pending).toBe(false);
  });

  it('stop during boot cancels the pending go', async () => {
    const boot = deferred();
    const { engine, calls } = fakeEngine({ boot: boot.promise });
    const session = new Session(engine);

    const going = session.go('s("bd")');
    session.stop();
    boot.resolve();
    await going;

    expect(calls).toEqual(['stop']);
    expect(session.getSnapshot()).toMatchObject({ transportRunning: false, outputOn: false, pending: false });
  });

  it('a failed boot surfaces as an error', async () => {
    const session = new Session(fakeEngine({ boot: Promise.reject(new Error('no audio')) }).engine);

    await session.go('s("bd")');

    expect(session.getSnapshot()).toMatchObject({ pending: false, error: 'no audio' });
  });

  it('notifies subscribers on change', async () => {
    const session = new Session(fakeEngine().engine);
    let notified = 0;
    session.subscribe(() => notified++);

    await session.go('s("bd")');

    expect(notified).toBeGreaterThan(0);
  });
});
