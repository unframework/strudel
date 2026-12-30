import { InternalTransport } from '../transport/internalTransport.ts';
import { Session, type Clock, type CodeRange, type Output, type Runtime, type ScheduledHap } from './session.ts';
import { SessionDeck, unprepared } from './sessionDeck.ts';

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
  clock = { now: () => 0, activate: () => {} },
}: { evaluating?: Promise<void>; output?: Output; clock?: Clock } = {}) {
  const calls: string[] = [];
  let lastVersion = 0;
  let schedule: (hap: ScheduledHap) => void = () => {};

  output ??= { ...silentOutput, activate: () => calls.push('activate') };

  const runtime: Runtime = {
    prepare: unprepared,
    createRepl(_transport, _output, onScheduled) {
      schedule = onScheduled;
      return {
        async evaluate(code) {
          calls.push(`evaluate ${code}`);
          await evaluating;
          if (code.includes('broken')) throw new SyntaxError('Unexpected token');
          return { version: ++lastVersion, locations: wordsInQuotes(code), mounts: [] };
        },
        dispose() {
          calls.push('dispose');
        },
      };
    },
  };

  const transport = new InternalTransport(clock);
  return { session: new Session(runtime, transport, output), calls, schedule: (hap: ScheduledHap) => schedule(hap) };
}

/** Steps through the quoted words of the playing pattern while the session is live. */
function tickingFakeSession(options: Parameters<typeof fakeSession>[0]) {
  const step = 0.25;
  const clock = { now: () => performance.now() / 1000, activate: () => {} };
  const { session, schedule } = fakeSession({ ...options, clock });

  let count = 0;
  const ticker = setInterval(() => {
    const { live, pattern } = session.getSnapshot();
    if (!live) return clearInterval(ticker);
    if (pattern === null || pattern.locations.length === 0) return;
    const start = clock.now();
    const location = pattern.locations[count++ % pattern.locations.length];
    schedule({ version: pattern.version, start, end: start + step, locations: [location] });
  }, step * 1000);

  return session;
}

export function bootedFakeDeck({
  code,
  id = 'p1',
  evaluating,
}: { code?: string; id?: string; evaluating?: Promise<void> } = {}) {
  const output: Output = {
    ...silentOutput,
    readLevel: () => (deck.getSnapshot()?.getSnapshot().live ? 0.15 + 0.1 * Math.sin(performance.now() / 120) : 0),
  };
  const deck = new SessionDeck(output, (output) => tickingFakeSession({ evaluating, output }));
  if (code !== undefined) void deck.go(code, id);
  return Promise.resolve(deck);
}

export function failedBoot(message: string) {
  const boot = Promise.reject<SessionDeck>(new Error(message));
  boot.catch(() => {}); // observed later by SessionDeckProvider
  return boot;
}
