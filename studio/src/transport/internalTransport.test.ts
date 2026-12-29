import { describe, expect, it } from 'vitest';
import { InternalTransport } from './internalTransport.ts';

function fakeClock() {
  const clock = { time: 10, now: () => clock.time, activate: () => {} };
  return clock;
}

describe('InternalTransport', () => {
  it('runs from cycle 0 at its creation time', () => {
    const transport = new InternalTransport(fakeClock());

    expect(transport.cycleAt(10)).toBe(0);
    expect(transport.cycleAt(14)).toBe(2);
    expect(transport.timeAt(2)).toBe(14);
  });

  it('keeps the position continuous across a tempo change', () => {
    const clock = fakeClock();
    const transport = new InternalTransport(clock);

    clock.time = 14;
    transport.setCps(1);

    expect(transport.cycleAt(14)).toBe(2);
    expect(transport.cycleAt(15)).toBe(3);
  });

  it('notifies on tempo change', () => {
    const transport = new InternalTransport(fakeClock());
    let notified = 0;
    transport.subscribe(() => notified++);

    transport.setCps(1);

    expect(notified).toBe(1);
    expect(transport.getSnapshot()).toEqual({ cps: 1 });
  });
});
