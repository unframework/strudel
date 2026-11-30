import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Aftertouch } from '../aftertouch.mjs';
import { s } from '../controls.mjs';
import { ref } from '@strudel/pattern';

let knob, now, aftertouch, touches;
const hapOf = (pat) => pat.queryArc(0, 1)[0];
const track = (hap, until) => aftertouch.track(hap, until, (touchid, changes) => touches.push({ touchid, changes }));

beforeEach(() => {
  vi.useFakeTimers();
  knob = 0.5;
  now = 0;
  touches = [];
  aftertouch = new Aftertouch(() => now);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Aftertouch', () => {
  const pat = s('saw').lpf(ref(() => knob).range(200, 2000));

  it('tags tracked haps with sequential touch ids', () => {
    expect(track(hapOf(pat), 1).value.touchid).toBe(0);
    expect(track(hapOf(pat), 1).value.touchid).toBe(1);
  });

  it('pushes only the controls that changed', () => {
    track(hapOf(pat), 1);
    vi.advanceTimersByTime(50);
    expect(touches).toEqual([]);

    knob = 1;
    vi.advanceTimersByTime(50);
    expect(touches).toEqual([{ touchid: 0, changes: { cutoff: 2000 } }]);
  });

  it('touches haps that have not started sounding yet', () => {
    track(hapOf(pat.late(0.5)), 2);
    knob = 0;
    vi.advanceTimersByTime(20);
    expect(touches).toEqual([{ touchid: 0, changes: { cutoff: 200 } }]);
  });

  it('stops touching once the hap has ended', () => {
    track(hapOf(pat), 1);
    now = 1.5;
    knob = 1;
    vi.advanceTimersByTime(50);
    expect(touches).toEqual([]);
    expect(aftertouch.touches.size).toBe(0);
  });
});
