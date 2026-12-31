import { errorMessage } from '../helpers/errorMessage.ts';
import { Notifier } from '../helpers/notifier.ts';
import type { InternalTransport } from '../transport/internalTransport.ts';

export interface CodeRange {
  from: number;
  to: number;
}

/** State that a call created while running, held for as long as its evaluation is live. */
export interface Mount {
  type: string;
}

/** A call in the evaluated code, with a mount for each time it ran. */
export interface Site extends CodeRange {
  mounts: Mount[];
}

export interface Evaluation {
  version: number;
  /** Ranges in the evaluated code that haps can point back to. */
  locations: CodeRange[];
  sites: Site[];
}

/** A hap of evaluation `version`, sounding from `start` to `end` on the transport clock. */
export interface ScheduledHap {
  version: number;
  start: number;
  end: number;
  locations: CodeRange[];
  color?: string;
  markcss?: string;
}

export interface Repl {
  /** Rejects with the evaluation error; the previous pattern keeps playing. */
  evaluate(code: string): Promise<Evaluation>;
  dispose(): void;
}

export interface Clock {
  now(): number;
  activate(): void;
}

export interface Output {
  onSchedule: (hap: unknown, time: number, cps: number) => void;
  activate(): void;
  readLevel(): number;
}

export interface TextInsert {
  at: number;
  text: string;
}

export interface Runtime {
  /** What to insert into the code before submitting it, e.g. ids for new cues. */
  prepare(code: string): TextInsert[];
  createRepl(transport: InternalTransport, output: Output, onScheduled: (hap: ScheduledHap) => void): Repl;
}

export interface EvaluatedPattern extends Evaluation {
  code: string;
  meta: unknown;
}

export interface EvaluationStatus {
  meta: unknown;
  error: string | null;
}

export interface SessionSnapshot {
  live: boolean;
  pending: boolean;
  lastEval: EvaluationStatus | null;
  /** The last successfully evaluated pattern, which keeps playing through failed evaluations. */
  pattern: EvaluatedPattern | null;
}

export class Session extends Notifier {
  private snapshot: SessionSnapshot = { live: true, pending: false, lastEval: null, pattern: null };
  private readonly repl: Repl;
  private scheduled: ScheduledHap[] = [];

  constructor(
    runtime: Runtime,
    readonly transport: InternalTransport,
    private readonly output: Output,
  ) {
    super();
    this.repl = runtime.createRepl(transport, output, this.record);
  }

  getSnapshot = (): SessionSnapshot => this.snapshot;

  go = async (code: string, meta?: unknown): Promise<void> => {
    if (!this.snapshot.live) throw new Error('session is stopped');
    this.output.activate();
    this.update({ pending: true, lastEval: { meta, error: null } });

    try {
      const evaluation = await this.repl.evaluate(code);
      if (this.snapshot.live) this.update({ pending: false, pattern: { ...evaluation, code, meta } });
    } catch (err) {
      if (this.snapshot.live) this.update({ pending: false, lastEval: { meta, error: errorMessage(err) } });
    }
  };

  queryHaps = (): ScheduledHap[] => {
    const now = this.transport.clock.now();
    return this.scheduled.filter(({ start, end }) => start <= now && now < end);
  };

  stop = (): void => {
    if (!this.snapshot.live) return;
    this.update({ live: false, pending: false });
    this.repl.dispose();
    this.scheduled = [];
  };

  private record = (hap: ScheduledHap) => {
    const now = this.transport.clock.now();
    this.scheduled = this.scheduled.filter(({ end }) => now < end);
    this.scheduled.push(hap);
  };

  private update(patch: Partial<SessionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.notify();
  }
}
