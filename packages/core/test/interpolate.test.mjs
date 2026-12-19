import { describe, expect, it } from 'vitest';
import { ref } from '@strudel/pattern';
import { interpolateControls, lpf, note, s, sequence } from '../index.mjs';

const values = (pat) => pat.firstCycle().map((hap) => hap.value);

describe('interpolateControls', () => {
  it('moves numeric fields linearly and frequencies on a log scale', () => {
    expect(interpolateControls({ gain: 1, cutoff: 100 }, { gain: 0, cutoff: 10000 }, 0.5)).toEqual({
      gain: 0.5,
      cutoff: 1000,
    });
  });

  it('clamps exponential ends to the floor but lands exactly on the target', () => {
    expect(interpolateControls({ cutoff: 2000 }, { cutoff: 0 }, 0.5)).toEqual({ cutoff: 200 });
    expect(interpolateControls({ cutoff: 2000 }, { cutoff: -5 }, 1)).toEqual({ cutoff: -5 });
  });

  it('starts fields the source lacks from their neutral value, leaving them unset at 0', () => {
    expect(interpolateControls({ s: 'saw' }, { cutoff: 200 }, 0)).toEqual({ s: 'saw' });
    expect(interpolateControls({ s: 'saw' }, { cutoff: 200 }, 0.5)).toEqual({ s: 'saw', cutoff: 2000 });
    expect(interpolateControls({ s: 'saw' }, { gain: 0 }, 0.25)).toEqual({ s: 'saw', gain: 0.75 });
  });

  it('jumps to fields without a neutral value as soon as the ramp starts', () => {
    expect(interpolateControls({}, { crush: 4 }, 0.1)).toEqual({ crush: 4 });
  });

  it('switches non-numeric fields halfway and keeps fields the target lacks', () => {
    const source = { s: 'bd', note: 'c3', pan: 0 };
    expect(interpolateControls(source, { s: 'sd' }, 0.4)).toEqual(source);
    expect(interpolateControls(source, { s: 'sd' }, 0.5)).toEqual({ ...source, s: 'sd' });
  });
});

describe('x', () => {
  it('replaces each event with a control target by its presence at its start', () => {
    const pat = s(sequence('a', 'a', 'a', 'a'))
      .gain(1)
      .x(sequence(1, 0.75, 0.5, -1), { gain: 0 });
    expect(values(pat).map((v) => v.gain)).toEqual([1, 0.75, 0.5, 0]);
  });

  it('moves towards a target built from the pattern, following its structure', () => {
    const pat = note(sequence(48, 60)).x(0.5, (p) => p.add(note(12)).lpf(200).fast(2));
    expect(values(pat)).toEqual([
      { note: 54, cutoff: 2000 },
      { note: 66, cutoff: 2000 },
      { note: 54, cutoff: 2000 },
      { note: 66, cutoff: 2000 },
    ]);
  });

  it('plays events the target adds from elsewhere as they are', () => {
    const pat = s('bd').x(0.5, (p) => p.stack(s('hh').lpf(300)));
    expect(values(pat)).toEqual([{ s: 'bd' }, { s: 'hh', cutoff: 300 }]);
  });

  it('leaves the pattern alone at 1 and lands on the target at 0', () => {
    const pat = s('bd').lpf(800);
    expect(values(pat.x(1, lpf(100).gain(0)))).toEqual([{ s: 'bd', cutoff: 800 }]);
    expect(values(pat.x(0, lpf(100).gain(0)))).toEqual([{ s: 'bd', cutoff: 100, gain: 0 }]);
  });

  it('moves plain numbers linearly towards a value or a built target', () => {
    expect(values(sequence(0, 10).x(0.5, 100))).toEqual([50, 55]);
    expect(values(sequence(0, 10).x(1, (p) => p.add(100)))).toEqual([0, 10]);
    expect(values(sequence(0, 10).x(0.75, (p) => p.add(100)))).toEqual([25, 35]);
  });

  it('keeps an outer source through an x nested in the target', () => {
    const pat = s('bd')
      .gain(1)
      .x(0.5, (p) => p.x(0, { gain: 0.5 }).postgain(0));
    expect(values(pat)).toEqual([{ s: 'bd', gain: 0.75, postgain: 0.5 }]);
  });

  it('rereads a live source', () => {
    let knob = 0.4;
    const hap = s('bd')
      .gain(ref(() => knob))
      .x(0.5, { gain: 0 })
      .queryArc(0, 1)[0];
    knob = 1;
    expect(hap.live.read()).toEqual({ s: 'bd', gain: 0.5 });
  });
});
