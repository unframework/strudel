import { errorMessage } from '../helpers/errorMessage.ts';
import { Notifier } from '../helpers/notifier.ts';
import type { InternalTransport } from '../transport/internalTransport.ts';

export interface ReplState {
  pending: boolean;
  error?: unknown;
}

export interface Repl {
  evaluate(code: string): Promise<unknown>;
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

export interface SessionSnapshot {
  live: boolean;
  pending: boolean;
  source: string | null;
  error: string | null;
}

export class Session extends Notifier {
  private snapshot: SessionSnapshot = { live: true, pending: false, source: null, error: null };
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
      await this.repl.evaluate(code);
    } catch (err) {
      if (this.snapshot.live) this.update({ pending: false, error: errorMessage(err) });
    }
  };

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
