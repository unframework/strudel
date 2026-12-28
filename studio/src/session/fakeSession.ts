import { InternalTransport } from '../transport/internalTransport.ts';
import { Session, type Output, type ReplState, type Runtime } from './session.ts';
import { SessionDeck } from './sessionDeck.ts';

export function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

export function fakeSession({ evaluating = Promise.resolve() }: { evaluating?: Promise<void> } = {}) {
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

export function bootedFakeDeck({
  code,
  source = 'p1',
  evaluating,
}: { code?: string; source?: string; evaluating?: Promise<void> } = {}) {
  const deck = new SessionDeck(() => fakeSession({ evaluating }).session);
  if (code !== undefined) void deck.go(code, source);
  return Promise.resolve(deck);
}

export function failedBoot(message: string) {
  const boot = Promise.reject<SessionDeck>(new Error(message));
  boot.catch(() => {}); // observed later by SessionDeckProvider
  return boot;
}
