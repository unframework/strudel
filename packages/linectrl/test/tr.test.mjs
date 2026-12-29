import { describe, it, expect } from 'vitest';
import { gain, s, sequence, silence } from '@strudel/core';
import '../index.mjs';

const hits = (pat) =>
  pat
    .queryArc(0, 1)
    .sort((a, b) => a.whole.begin.compare(b.whole.begin))
    .map((hap) => [hap.whole.begin.toFraction(), hap.value]);

const kicks = () => sequence('B', silence, 'Bg', 'Be', silence, 'Bge', silence, silence).tr('B', s('bd'));
const ghost = (p) => p.late(-1 / 16).gain(0.4);
const echo = (p) => p.late(1 / 8).gain(0.5);

describe('tr', () => {
  it('sets a control pattern given in place of a callback', () => {
    expect(hits(sequence('B', 'S').tr('BS', s('bd'), s('sd')))).toEqual([
      ['0', { t: 'B', s: 'bd' }],
      ['1/2', { t: 'S', s: 'sd' }],
    ]);
  });

  it('mixes callbacks and control patterns per tag', () => {
    expect(hits(sequence('a', 'b', 'c').tr('ab', [(p) => p.s('bd'), gain(0.2)]))).toEqual([
      ['0', { t: 'a', s: 'bd' }],
      ['1/3', { t: 'b', gain: 0.2 }],
      ['2/3', { t: 'c' }],
    ]);
  });

  it('routes a hap to its first matching tag only', () => {
    const bge = hits(kicks().tr('ge', [ghost, echo])).filter(([, v]) => v.t === 'Bge');
    expect(bge).toEqual([['9/16', { t: 'Bge', s: 'bd', gain: 0.4 }]]);
  });
});

describe('trl', () => {
  it('layers every matching tag over the originals without compounding', () => {
    const bge = hits(kicks().trl('ge', [ghost, echo])).filter(([, v]) => v.t === 'Bge');
    expect(bge).toEqual([
      ['9/16', { t: 'Bge', s: 'bd', gain: 0.4 }],
      ['5/8', { t: 'Bge', s: 'bd' }],
      ['3/4', { t: 'Bge', s: 'bd', gain: 0.5 }],
    ]);
  });

  it('layers a control pattern given in place of a callback', () => {
    expect(hits(sequence('a', 'b').trl('a', gain(0.5)))).toEqual([
      ['0', { t: 'a' }],
      ['0', { t: 'a', gain: 0.5 }],
      ['1/2', { t: 'b' }],
    ]);
  });
});
