import { Notifier } from '../helpers/notifier.ts';
import type { Clock } from '../session/session.ts';

export interface TransportSnapshot {
  cps: number;
}

export class InternalTransport extends Notifier {
  readonly catchup = 0.2;
  readonly generation = 0;
  readonly jumpCycle = 0;
  private snapshot: TransportSnapshot = { cps: 0.5 };
  private anchor: { cycle: number; time: number };

  constructor(readonly clock: Clock) {
    super();
    this.anchor = { cycle: 0, time: clock.now() };
  }

  getSnapshot = (): TransportSnapshot => this.snapshot;

  get cps() {
    return this.snapshot.cps;
  }

  cycleAt = (time: number) => this.anchor.cycle + (time - this.anchor.time) * this.cps;

  timeAt = (cycle: number) => this.anchor.time + (cycle - this.anchor.cycle) / this.cps;

  currentCycle = () => this.cycleAt(this.clock.now());

  isRunning = () => true;

  setCps = (cps: number) => {
    const time = this.clock.now();
    this.anchor = { cycle: this.cycleAt(time), time };
    this.snapshot = { cps };
    this.notify();
  };
}
