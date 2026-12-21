import { Notifier } from '../notifier.ts';
import type { Clock } from '../session/session.ts';

export interface TransportSnapshot {
  running: boolean;
  cps: number;
}

export class InternalTransport extends Notifier {
  readonly catchup = 0.2;
  generation = 0;
  jumpCycle = 0;
  private snapshot: TransportSnapshot = { running: false, cps: 0.5 };
  private anchor = { cycle: 0, time: 0 };

  constructor(readonly clock: Clock) {
    super();
  }

  getSnapshot = (): TransportSnapshot => this.snapshot;

  get cps() {
    return this.snapshot.cps;
  }

  cycleAt = (time: number) =>
    this.snapshot.running ? this.anchor.cycle + (time - this.anchor.time) * this.cps : this.anchor.cycle;

  timeAt = (cycle: number) => this.anchor.time + (cycle - this.anchor.cycle) / this.cps;

  currentCycle = () => this.cycleAt(this.clock.now());

  isRunning = () => this.snapshot.running;

  isStopped = () => !this.snapshot.running;

  start = () => {
    this.generation++;
    this.jumpCycle = 0;
    this.anchor = { cycle: 0, time: this.clock.now() };
    this.update({ running: true });
  };

  setCps = (cps: number) => {
    const time = this.clock.now();
    this.anchor = { cycle: this.cycleAt(time), time };
    this.update({ cps });
  };

  private update(patch: Partial<TransportSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.notify();
  }
}
