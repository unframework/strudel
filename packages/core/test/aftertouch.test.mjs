import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Aftertouch, refsChanged } from '../aftertouch.mjs';
import { s } from '../controls.mjs';
import { ref } from '@strudel/pattern';
import { getSchedule } from '../repl.mjs';

let knob, now, aftertouch, touches;
const hapOf = (pat) => pat.queryArc(0, 1)[0];
const track = (hap, until) => aftertouch.track(hap, until, (touchid, changes) => touches.push({ touchid, changes }));
const turn = async (value) => {
  knob = value;
  refsChanged();
  await Promise.resolve();
};

beforeEach(() => {
  knob = 0.5;
  now = 0;
  touches = [];
  aftertouch = new Aftertouch(() => now);
});

afterEach(async () => {
  now = Infinity;
  await turn(knob);
});

describe('Aftertouch', () => {
  const pat = s('saw').lpf(ref(() => knob).range(200, 2000));

  it('tags tracked haps with sequential touch ids', () => {
    expect(track(hapOf(pat), 1).value.touchid).toBe(0);
    expect(track(hapOf(pat), 1).value.touchid).toBe(1);
  });

  it('pushes only the controls that changed', async () => {
    track(hapOf(pat), 1);
    await turn(0.5);
    expect(touches).toEqual([]);

    await turn(1);
    expect(touches).toEqual([{ touchid: 0, changes: { cutoff: 2000 } }]);
  });

  it('coalesces a burst of changes into one push', async () => {
    track(hapOf(pat), 1);
    knob = 0;
    refsChanged();
    await turn(1);
    expect(touches).toEqual([{ touchid: 0, changes: { cutoff: 2000 } }]);
  });

  it('touches haps that have not started sounding yet', async () => {
    track(hapOf(pat.late(0.5)), 2);
    await turn(0);
    expect(touches).toEqual([{ touchid: 0, changes: { cutoff: 200 } }]);
  });

  it('stops touching once the hap has ended', async () => {
    track(hapOf(pat), 1);
    now = 1.5;
    await turn(1);
    expect(touches).toEqual([]);
    expect(aftertouch.touches.size).toBe(0);
  });

  it('expires ended haps when tracking new ones', () => {
    track(hapOf(pat), 1);
    now = 1.5;
    track(hapOf(pat), 2);
    expect([...aftertouch.touches.keys()]).toEqual([1]);
  });
});

describe('getSchedule', () => {
  const pat = s('saw').lpf(ref(() => knob).range(200, 2000));
  const touchLog = (log) => Object.assign(() => {}, { aftertouch: (touchid, changes) => log.push(changes) });

  it('touches haps sent through a pattern-level schedule', async () => {
    const sent = [];
    const onSchedule = Object.assign((hap) => sent.push(hap.value), touchLog(touches));
    const schedule = getSchedule({ onSchedule: touchLog([]), aftertouch });

    await schedule(hapOf(pat.onSchedule(onSchedule)), 0, 1);
    await turn(1);
    expect(sent[0].touchid).toBe(0);
    expect(touches).toEqual([{ cutoff: 2000 }]);
  });

  it('reports haps routed past the default output as scheduled', async () => {
    const scheduled = [];
    const schedule = getSchedule({
      onSchedule: () => scheduled.push('default'),
      onScheduled: (hap, t) => scheduled.push(t),
      aftertouch,
    });

    await schedule(hapOf(pat.onSchedule(() => {})), 2, 1);
    expect(scheduled).toEqual([2]);
  });
});
