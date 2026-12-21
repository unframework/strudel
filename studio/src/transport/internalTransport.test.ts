import { describe, expect, it } from 'vitest';
import { InternalTransport } from './internalTransport.ts';

function fakeClock() {
  const clock = { time: 10, now: () => clock.time, activate: () => {} };
  return clock;
}

describe('InternalTransport', () => {
  it('holds at cycle 0 until started', () => {
    const clock = fakeClock();
    const transport = new InternalTransport(clock);

    clock.time = 20;

    expect(transport.isStopped()).toBe(true);
    expect(transport.cycleAt(clock.time)).toBe(0);
  });

  it('runs from cycle 0 at the start time', () => {
    const clock = fakeClock();
    const transport = new InternalTransport(clock);

    transport.start();

    expect(transport.isRunning()).toBe(true);
    expect(transport.cycleAt(10)).toBe(0);
    expect(transport.cycleAt(14)).toBe(2);
    expect(transport.timeAt(2)).toBe(14);
  });

  it('keeps the position continuous across a tempo change', () => {
    const clock = fakeClock();
    const transport = new InternalTransport(clock);
    transport.start();

    clock.time = 14;
    transport.setCps(1);

    expect(transport.cycleAt(14)).toBe(2);
    expect(transport.cycleAt(15)).toBe(3);
    expect(transport.generation).toBe(1);
  });

  it('restarting jumps back to cycle 0 as a new generation', () => {
    const clock = fakeClock();
    const transport = new InternalTransport(clock);
    transport.start();

    clock.time = 30;
    transport.start();

    expect(transport.cycleAt(30)).toBe(0);
    expect(transport.generation).toBe(2);
    expect(transport.jumpCycle).toBe(0);
  });

  it('notifies on start and tempo change', () => {
    const transport = new InternalTransport(fakeClock());
    let notified = 0;
    transport.subscribe(() => notified++);

    transport.start();
    transport.setCps(1);

    expect(notified).toBe(2);
    expect(transport.getSnapshot()).toEqual({ running: true, cps: 1 });
  });
});
