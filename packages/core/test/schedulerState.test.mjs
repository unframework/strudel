import { describe, expect, it, vi } from 'vitest';
import { setClockSource, setClockSourceFunc } from '../schedulerState.mjs';

describe('setClockSource', () => {
  it('hands a source set before the scheduler exists to the scheduler once it registers', () => {
    const source = { cps: 1 };
    setClockSource(source);

    const schedulerSetClockSource = vi.fn();
    setClockSourceFunc(schedulerSetClockSource);

    expect(schedulerSetClockSource).toHaveBeenCalledWith(source);
    setClockSource(null);
  });
});
