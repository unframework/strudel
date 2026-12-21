import { errorMessage } from '../errorMessage.ts';
import { Notifier } from '../notifier.ts';

export interface ReplState {
  started: boolean;
  pending: boolean;
  error?: unknown;
}

export interface Repl {
  evaluate(code: string): Promise<unknown>;
  stop(): void;
}

export interface Clock {
  now(): number;
  activate(): void;
}

export interface Output {
  onSchedule: (hap: unknown, time: number, cps: number) => void;
  activate(): void;
}

export interface Runtime {
  createRepl(clock: Clock, output: Output, onUpdateState: (state: ReplState) => void): Repl;
}

export interface SessionSnapshot {
  transportRunning: boolean;
  outputOn: boolean;
  pending: boolean;
  error: string | null;
}

export class Session extends Notifier {
  private snapshot: SessionSnapshot = { transportRunning: false, outputOn: false, pending: false, error: null };
  private readonly repl: Repl;
  private stops = 0;

  constructor(
    runtime: Runtime,
    clock: Clock,
    private readonly output: Output,
  ) {
    super();
    this.repl = runtime.createRepl(clock, output, (state) =>
      this.update({
        transportRunning: state.started,
        pending: state.pending,
        error: state.error === undefined ? null : errorMessage(state.error),
      }),
    );
  }

  getSnapshot = (): SessionSnapshot => this.snapshot;

  go = async (code: string): Promise<void> => {
    this.output.activate();
    const stops = this.stops;

    try {
      const pattern = await this.repl.evaluate(code);
      if (this.stops !== stops) {
        this.repl.stop();
        return;
      }
      if (pattern !== undefined) this.update({ outputOn: true });
    } catch (err) {
      this.update({ pending: false, error: errorMessage(err) });
    }
  };

  stop = (): void => {
    this.stops++;
    this.repl.stop();
    this.update({ outputOn: false, pending: false });
  };

  private update(patch: Partial<SessionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.notify();
  }
}
