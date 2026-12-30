import { afterEach, describe, expect, it, vi } from 'vitest';
import { Cyclist, getRunSignal, getRunStartCycle, nextBoundary, restartRun, setIsStarted } from '../index.mjs';

describe('nextBoundary', () => {
  it('rounds up to a multiple of align', () => {
    expect(nextBoundary(10.5, 4)).toBe(12);
    expect(nextBoundary(12, 4)).toBe(12);
    expect(nextBoundary(0.3, 0.5)).toBe(0.5);
  });

  it('starts right away with align 0', () => {
    expect(nextBoundary(10.5, 0)).toBe(10.5);
  });
});

describe('run signal', () => {
  afterEach(() => setIsStarted(false));

  it('lasts from start to stop', () => {
    expect(getRunSignal()).toBe(null);
    setIsStarted(true);
    const run = getRunSignal();
    expect(run.aborted).toBe(false);

    setIsStarted(false);
    expect(run.aborted).toBe(true);
    expect(getRunSignal()).toBe(null);
  });

  it('is new after a stop and start with no read in between', () => {
    setIsStarted(true);
    const run = getRunSignal();
    setIsStarted(false);
    setIsStarted(true);
    expect(getRunSignal()).not.toBe(run);
    expect(getRunSignal().aborted).toBe(false);
  });

  it('restarts only while started', () => {
    restartRun();
    expect(getRunSignal()).toBe(null);

    setIsStarted(true);
    const run = getRunSignal();
    restartRun();
    expect(run.aborted).toBe(true);
    expect(getRunSignal().aborted).toBe(false);
  });

  it('knows the cycle it started from', () => {
    expect(getRunStartCycle()).toBe(null);
    setIsStarted(true, 3);
    expect(getRunStartCycle()).toBe(3);
    restartRun(5.25);
    expect(getRunStartCycle()).toBe(5.25);
  });
});

describe('Cyclist', () => {
  it('starts a run from where it was paused', async () => {
    const onToggle = vi.fn();
    const cyclist = new Cyclist({ getTime: () => 0, onToggle, setInterval, clearInterval });
    cyclist.pattern = { queryArc: () => [] };
    cyclist.lastEnd = 3;

    await cyclist.start();
    cyclist.stop();

    expect(onToggle).toHaveBeenNthCalledWith(1, true, 3);
  });
});

describe('Cyclist following an external clock', () => {
  it('restarts when the clock jumps while running', () => {
    const onRestart = vi.fn();
    const source = {
      cps: 1,
      generation: 0,
      cycleAt: (time) => time,
      timeAt: (cycle) => cycle,
      isRunning: () => true,
    };
    const cyclist = new Cyclist({ getTime: () => 4, onRestart, setInterval, clearInterval });
    cyclist.pattern = { queryArc: () => [] };
    cyclist.setClockSource(source);

    cyclist.externalTick(4, 0.05, 4);
    cyclist.externalTick(4.05, 0.05, 4);
    expect(onRestart).toHaveBeenCalledTimes(1);
    expect(onRestart).toHaveBeenCalledWith(0);

    source.generation++;
    cyclist.externalTick(4.1, 0.05, 4);
    expect(onRestart).toHaveBeenCalledTimes(2);
  });

  it('hands setcps to a source that takes tempo', () => {
    const source = {
      cps: 1,
      generation: 0,
      cycleAt: (t) => t,
      timeAt: (c) => c,
      isRunning: () => true,
      setCps: vi.fn(),
    };
    const cyclist = new Cyclist({ getTime: () => 0, setInterval, clearInterval });
    cyclist.setClockSource(source);

    cyclist.setCps(2);

    expect(source.setCps).toHaveBeenCalledWith(2);
    expect(cyclist.cps).toBe(2);
  });

  it('ignores setcps while a source without tempo is in charge', () => {
    const source = { cps: 1, generation: 0, cycleAt: (t) => t, timeAt: (c) => c, isRunning: () => true };
    const cyclist = new Cyclist({ getTime: () => 4, setInterval, clearInterval });
    cyclist.pattern = { queryArc: () => [] };
    cyclist.setClockSource(source);
    cyclist.externalTick(4, 0.05, 4);

    cyclist.setCps(2);

    expect(cyclist.cps).toBe(1);
  });
});
