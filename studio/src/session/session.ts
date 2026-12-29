import { errorMessage } from '../helpers/errorMessage.ts';
import { Notifier } from '../helpers/notifier.ts';
import type { InternalTransport } from '../transport/internalTransport.ts';

export interface ReplState {
  pending: boolean;
  error?: unknown;
}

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
  /** Resolves to undefined when the evaluation fails. */
  evaluate(code: string): Promise<Evaluation | undefined>;
  activeHaps(): ActiveHap[];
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
  createRepl(transport: InternalTransport, output: Output, onUpdateState: (state: ReplState) => void): Repl;
}

export interface Playing extends Evaluation {
  source: string;
  code: string;
}

export interface SessionSnapshot {
  live: boolean;
  pending: boolean;
  source: string | null;
  error: string | null;
  /** The last successful evaluation, which keeps playing through failed ones. */
  playing: Playing | null;
}

export class Session extends Notifier {
  private snapshot: SessionSnapshot = { live: true, pending: false, source: null, error: null, playing: null };
  private readonly repl: Repl;

  constructor(
    runtime: Runtime,
    readonly transport: InternalTransport,
    private readonly output: Output,
  ) {
    super();
    this.repl = runtime.createRepl(transport, output, (state) => {
      if (!this.snapshot.live) return;
      this.update({
        pending: state.pending,
        error: state.error === undefined ? null : errorMessage(state.error),
      });
    });
  }

  getSnapshot = (): SessionSnapshot => this.snapshot;

  go = async (code: string, source: string): Promise<void> => {
    if (!this.snapshot.live) throw new Error('session is stopped');
    this.output.activate();
    this.update({ source });

    try {
      const evaluation = await this.repl.evaluate(code);
      if (evaluation !== undefined && this.snapshot.live) this.update({ playing: { ...evaluation, source, code } });
    } catch (err) {
      if (this.snapshot.live) this.update({ pending: false, error: errorMessage(err) });
    }
  };

  activeHaps = (): ActiveHap[] => this.repl.activeHaps();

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
