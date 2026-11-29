import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CueRun,
  SETTLED,
  cuePhase,
  cueRun,
  enter,
  enter4,
  exit,
  exit2,
  exit4,
  gain,
  nextBoundary,
  s,
  sequence,
  setCpsFunc,
  setIsStarted,
  setTime,
} from '../index.mjs';

function createRun(randoms = [0.1, 0.2, 0.3]) {
  const clock = { cycle: 10.5, now: () => clock.cycle };
  let i = 0;
  const run = new CueRun(clock, () => randoms[i++ % randoms.length]);
  return { run, clock };
}

describe('CueRun', () => {
  it('mints ids it has not minted before and that the code does not use', () => {
    const { run } = createRun([0.5, 0.5, 0.25, 0.75, 0.1]);

    expect(run.mint(new Set())).toBe('#i000');
    expect(run.mint(new Set())).toBe('#9000');
    expect(run.mint(new Set(['#r000']))).toBe('#3lll');
  });

  it('arms a fresh id at the next aligned boundary, once', () => {
    const { run, clock } = createRun();
    const id = run.mint(new Set());

    run.arm(id, 0, 4);
    clock.cycle = 11;
    run.arm(id, 0, 1);

    expect(run.get(id)).toEqual({ armedAt: 10.5, at: 12, len: 0 });
  });

  it('leaves ids from earlier runs or other sketches settled', () => {
    const { run } = createRun();
    run.arm('#abcd', 1, 0);
    expect(run.get('#abcd')).toBe(SETTLED);
  });

  it('settles fresh ids evaluated while stopped', () => {
    const { run, clock } = createRun();
    clock.cycle = null;
    const id = run.mint(new Set());
    run.arm(id, 1, 0);
    expect(run.get(id)).toBe(SETTLED);
  });

  it('drops pending changes when the transport stops or restarts', () => {
    const { run, clock } = createRun();
    const id = run.mint(new Set());
    run.arm(id, 1, 0);

    clock.cycle = null;
    run.get(id);
    clock.cycle = 0.2;

    expect(run.get(id)).toBe(SETTLED);
  });
});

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

describe('cuePhase', () => {
  const cue = { armedAt: 10, at: 12, len: 2 };

  it('counts down to the boundary, then through the ramp', () => {
    expect(cuePhase(cue, 11)).toEqual({ kind: 'waiting', progress: 0.5 });
    expect(cuePhase(cue, 12.5)).toEqual({ kind: 'ramping', progress: 0.25 });
    expect(cuePhase(cue, 14)).toEqual({ kind: 'settled' });
    expect(cuePhase(SETTLED, 0)).toEqual({ kind: 'settled' });
  });

  it('waits with an empty arc until an unaligned change starts', () => {
    expect(cuePhase({ armedAt: 12, at: 12, len: 2 }, 11.9)).toEqual({ kind: 'waiting', progress: 0 });
  });
});

function armAt(cycle, create) {
  transport.cycle = cycle;
  return create(cueRun.mint(new Set()));
}

const transport = { cycle: 0 };

const sample = (pat, ...cycles) => cycles.map((t) => pat.queryArc(t, t)[0].value);

describe('enter and exit', () => {
  beforeEach(() => {
    setCpsFunc(() => 0);
    setTime(() => transport.cycle);
    setIsStarted(true);
  });
  afterEach(() => setIsStarted(false));

  it('ramp between 0 and 1 from the aligned start', () => {
    const rise = armAt(1.5, (id) => enter(2, 2, id));
    const fall = armAt(1.5, (id) => exit(2, 2, id));

    expect(sample(rise, 1, 2, 3, 4, 5)).toEqual([0, 0, 0.5, 1, 1]);
    expect(sample(fall, 1, 2, 3, 4, 5)).toEqual([1, 1, 0.5, 0, 0]);
  });

  it('fix the length in the numbered shorthands, taking only align', () => {
    const rise = armAt(1, (id) => enter4(2, id));
    const fall = armAt(1, (id) => exit2(id));

    expect(sample(rise, 2, 4, 6)).toEqual([0, 0.5, 1]);
    expect(sample(fall, 1, 2, 3)).toEqual([1, 0.5, 0]);
  });

  it('sample at each note onset when used as a control', () => {
    const pat = s('bd')
      .fast(4)
      .mul(gain(armAt(0.5, (id) => exit(1, 0, id))));
    expect(pat.queryArc(0, 2).map((hap) => hap.value.gain)).toEqual([1, 1, 1, 0.75, 0.5, 0.25, 0, 0]);
  });

  it('drop notes by onset when used as a mask', () => {
    const pat = sequence('a', 'b', 'c', 'd').mask(armAt(0.5, (id) => exit(0, 0, id)));
    expect(pat.queryArc(0, 1).map((hap) => hap.value)).toEqual(['a', 'b']);
  });

  it('settle at the end value without an id', () => {
    expect(sample(enter(), 0)).toEqual([1]);
    expect(sample(exit4(), 0)).toEqual([0]);
  });

  it('reject malformed arguments', () => {
    expect(() => enter(-1)).toThrow(/enter\(\) expects len/);
    expect(() => exit(1, -1)).toThrow(/exit\(\) expects align/);
    expect(() => enter4(1, 2)).toThrow(/enter4\(\) got too many/);
    expect(() => enter(1, 'nope')).toThrow(/id/);
  });
});
