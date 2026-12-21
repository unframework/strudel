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

export interface Engine {
  boot(): Promise<void>;
  createRepl(onUpdateState: (state: ReplState) => void): Repl;
}

export interface SessionSnapshot {
  transportRunning: boolean;
  outputOn: boolean;
  pending: boolean;
  error: string | null;
}

const describe = (err: unknown) => (err instanceof Error ? err.message : String(err));

export class Session extends Notifier {
  private snapshot: SessionSnapshot = { transportRunning: false, outputOn: false, pending: false, error: null };
  private readonly repl: Repl;
  private stops = 0;

  constructor(private readonly engine: Engine) {
    super();
    this.repl = engine.createRepl((state) =>
      this.update({
        transportRunning: state.started,
        pending: state.pending,
        error: state.error === undefined ? null : describe(state.error),
      }),
    );
  }

  getSnapshot = (): SessionSnapshot => this.snapshot;

  go = async (code: string): Promise<void> => {
    const stops = this.stops;
    this.update({ pending: true });

    try {
      await this.engine.boot();
      if (this.stops !== stops) return;
      const pattern = await this.repl.evaluate(code);
      if (this.stops !== stops) {
        this.repl.stop();
        return;
      }
      if (pattern !== undefined) this.update({ outputOn: true });
    } catch (err) {
      this.update({ pending: false, error: describe(err) });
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
