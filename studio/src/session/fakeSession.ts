import { InternalTransport } from '../transport/internalTransport.ts';
import { Session, type CodeRange, type Output, type ReplState, type Runtime } from './session.ts';
import { SessionDeck } from './sessionDeck.ts';

export function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

function wordsInQuotes(code: string): CodeRange[] {
  return [...code.matchAll(/"[^"]*"/g)].flatMap((quoted) =>
    [...quoted[0].matchAll(/[^\s"]+/g)].map((word) => {
      const from = quoted.index + word.index;
      return { from, to: from + word[0].length };
    }),
  );
}

export const silentOutput: Output = { onSchedule: () => {}, activate: () => {}, readLevel: () => 0 };

export function fakeSession({
  evaluating = Promise.resolve(),
  output,
}: { evaluating?: Promise<void>; output?: Output } = {}) {
  const calls: string[] = [];
  let push: (state: ReplState) => void = () => {};
  let locations: CodeRange[] = [];

  output ??= { ...silentOutput, activate: () => calls.push('activate') };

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
          locations = wordsInQuotes(code);
          return { locations };
        },
        queryHaps() {
          if (locations.length === 0) return [];
          const step = Math.floor(performance.now() / 250);
          return [{ begin: step, locations: [locations[step % locations.length]] }];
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
  const output: Output = {
    ...silentOutput,
    readLevel: () => (deck.getSnapshot()?.getSnapshot().live ? 0.15 + 0.1 * Math.sin(performance.now() / 120) : 0),
  };
  const deck = new SessionDeck(output, (output) => fakeSession({ evaluating, output }).session);
  if (code !== undefined) void deck.go(code, source);
  return Promise.resolve(deck);
}

export function failedBoot(message: string) {
  const boot = Promise.reject<SessionDeck>(new Error(message));
  boot.catch(() => {}); // observed later by SessionDeckProvider
  return boot;
}
