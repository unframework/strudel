import { errorMessage } from '../errorMessage.ts';
import { Notifier } from '../notifier.ts';
import type { InternalTransport } from '../transport/internalTransport.ts';

export interface ReplState {
  pending: boolean;
  error?: unknown;
}

export interface Repl {
  evaluate(code: string): Promise<unknown>;
  mute(): void;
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
  createRepl(transport: InternalTransport, output: Output, onUpdateState: (state: ReplState) => void): Repl;
}

export interface SessionSnapshot {
  outputOn: boolean;
  pending: boolean;
  error: string | null;
}

export class Session extends Notifier {
  private snapshot: SessionSnapshot = { outputOn: false, pending: false, error: null };
  private readonly repl: Repl;
  private stops = 0;

  constructor(
    runtime: Runtime,
    readonly transport: InternalTransport,
    private readonly output: Output,
  ) {
    super();
    this.repl = runtime.createRepl(transport, output, (state) =>
      this.update({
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
        this.repl.mute();
        return;
      }
      if (pattern === undefined) return;

      this.update({ outputOn: true });
      if (!this.transport.isRunning()) this.transport.start();
    } catch (err) {
      this.update({ pending: false, error: errorMessage(err) });
    }
  };

  stop = (): void => {
    this.stops++;
    this.repl.mute();
    this.update({ outputOn: false, pending: false });
  };

  private update(patch: Partial<SessionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.notify();
  }
}
