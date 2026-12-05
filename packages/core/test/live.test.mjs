import { describe, it, expect, beforeEach } from 'vitest';
import { s } from '../controls.mjs';
import { pure, ref } from '../pattern.mjs';
import { sine } from '../signal.mjs';

let knob;
const cc = ref(() => knob);
const firstHap = (pat) => pat.queryArc(0, 1)[0];

beforeEach(() => {
  knob = 0.5;
});

describe('live values', () => {
  it('recompute a control from the current knob', () => {
    const hap = firstHap(s('saw').lpf(cc.range(200, 2000)));
    expect(hap.value).toEqual({ s: 'saw', cutoff: 1100 });
    knob = 1;
    expect(hap.live.read()).toEqual({ s: 'saw', cutoff: 2000 });
  });

  it('combine several knobs', () => {
    let other = 0.25;
    const hap = firstHap(cc.add(ref(() => other)));
    knob = 1;
    other = 2;
    expect(hap.live.read()).toBe(3);
  });

  it('freeze signals at the sampled time', () => {
    const hap = firstHap(cc.mul(sine));
    const sampled = hap.value / knob;
    knob = 2;
    expect(hap.live.read()).toBeCloseTo(sampled * 2);
  });

  it('survive time transformations', () => {
    const hap = firstHap(s('saw').gain(cc).slow(2).early(0.25));
    knob = 0.8;
    expect(hap.live.read()).toEqual({ s: 'saw', gain: 0.8 });
  });

  it('stay live when another knob picks the structure', () => {
    const hap = firstHap(cc.fast(ref(() => 2)));
    knob = 0.9;
    expect(hap.live.read()).toBe(0.9);
  });

  it('drop out when the knob picks an inner pattern', () => {
    const hap = firstHap(cc.fmap((v) => pure(v * 2)).innerJoin());
    expect(hap.value).toBe(1);
    expect(hap.live).toBeUndefined();
  });

  it('are absent for patterned refs and plain patterns', () => {
    knob = pure(3);
    expect(firstHap(cc).live).toBeUndefined();
    expect(firstHap(s('saw')).live).toBeUndefined();
  });
});
