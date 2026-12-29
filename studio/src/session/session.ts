import { errorMessage } from '../helpers/errorMessage.ts';
import { Notifier } from '../helpers/notifier.ts';
import type { InternalTransport } from '../transport/internalTransport.ts';

export interface CodeRange {
  from: number;
  to: number;
}

export interface Evaluation {
  /** Ranges in the evaluated code that haps can point back to. */
  locations: CodeRange[];
}

export interface ActiveHap {
  begin: number;
  locations: CodeRange[];
  color?: string;
  markcss?: string;
}

export interface Repl {
  /** Rejects with the evaluation error; the previous pattern keeps playing. */
  evaluate(code: string): Promise<Evaluation>;
  queryHaps(): ActiveHap[];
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

export interface Runtime {
  createRepl(transport: InternalTransport, output: Output): Repl;
}

export interface EvaluatedPattern extends Evaluation {
  id: string;
  code: string;
}

export interface EvaluationStatus {
  id: string;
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

  constructor(
    runtime: Runtime,
    readonly transport: InternalTransport,
    private readonly output: Output,
  ) {
    super();
    this.repl = runtime.createRepl(transport, output);
  }

  getSnapshot = (): SessionSnapshot => this.snapshot;

  go = async (code: string, id: string): Promise<void> => {
    if (!this.snapshot.live) throw new Error('session is stopped');
    this.output.activate();
    this.update({ pending: true, lastEval: { id, error: null } });

    try {
      const evaluation = await this.repl.evaluate(code);
      if (this.snapshot.live) this.update({ pending: false, pattern: { ...evaluation, id, code } });
    } catch (err) {
      if (this.snapshot.live) this.update({ pending: false, lastEval: { id, error: errorMessage(err) } });
    }
  };

  queryHaps = (): ActiveHap[] => this.repl.queryHaps();

  stop = (): void => {
    if (!this.snapshot.live) return;
    this.update({ live: false, pending: false });
    this.repl.dispose();
  };

  private update(patch: Partial<SessionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.notify();
  }
}
