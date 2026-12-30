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
  go,
  s,
  sequence,
  setCpsFunc,
  setIsStarted,
  setTime,
} from '../index.mjs';

// a new run whenever the transport starts, like the scheduler
function createClock(cycle) {
  let current = cycle;
  let run = cycle === null ? null : new AbortController();
  let start = cycle;
  return {
    get cycle() {
      return current;
    },
    set cycle(next) {
      if ((next === null) !== (current === null)) {
        run?.abort();
        run = next === null ? null : new AbortController();
        start = next;
      }
      current = next;
    },
    restart() {
      run.abort();
      run = new AbortController();
      start = current;
    },
    now: () => current,
    run: () => run?.signal ?? null,
    runStart: () => start,
  };
}

function createRun(randoms = [0.1, 0.2, 0.3]) {
  const clock = createClock(10.5);
  let i = 0;
  const run = new CueRun(clock, () => randoms[i++ % randoms.length]);
  return { run, clock };
}

describe('CueRun', () => {
  it('mints ids that are not cues yet and that the code does not use', () => {
    const { run } = createRun([0.5, 0.5, 0.25, 0.75, 0.1]);

    expect(run.mint(new Set())).toBe('#i000');
    expect(run.mint(new Set())).toBe('#9000');
    expect(run.mint(new Set(['#r000']))).toBe('#3lll');
  });

  it('keeps a minted id pending until armed, even once described', () => {
    const { run } = createRun();
    const id = run.mint(new Set());
    run.describe(id, 1, 0);

    expect(run.isPending(id)).toBe(true);
    expect(cuePhase(run.get(id), 10.5)).toEqual({ kind: 'waiting', progress: 0 });
    run.arm();
    expect(run.isPending(id)).toBe(false);
    expect(run.isPending('#zzzz')).toBe(false);
  });

  it('arms every pending id at once, and only once', () => {
    const { run, clock } = createRun();
    const [first, second] = [run.mint(new Set()), run.mint(new Set())];
    run.arm();
    clock.cycle = 11;
    run.arm();
    run.describe(first, 0, 4);
    run.describe(second, 2, 0);

    expect(run.get(first)).toMatchObject({ armedAt: 10.5, len: 0, align: 4 });
    expect(run.get(second)).toMatchObject({ armedAt: 10.5, len: 2, align: 0 });
  });

  it('arms ids minted in a run it has not read before', () => {
    const { run, clock } = createRun();
    clock.restart();
    const id = run.mint(new Set());
    run.arm();
    expect(run.get(id).armedAt).toBe(10.5);
  });

  it('waits while armed but not yet described', () => {
    const { run } = createRun();
    const id = run.mint(new Set());
    run.arm();
    expect(cuePhase(run.get(id), 11)).toEqual({ kind: 'waiting', progress: 0 });
  });

  it('reshapes an armed ramp around its arming cycle', () => {
    const { run } = createRun();
    const id = run.mint(new Set());
    run.arm();
    run.describe(id, 8, 0);
    expect(cuePhase(run.get(id), 19)).toEqual({ kind: 'settled' });
    run.describe(id, 16, 4);

    expect(cuePhase(run.get(id), 20)).toEqual({ kind: 'ramping', progress: 0.5 });
  });

  it('leaves ids from earlier runs or other sketches settled', () => {
    const { run } = createRun();
    run.describe('#abcd', 1, 0);
    run.arm();
    expect(run.get('#abcd')).toBe(SETTLED);
  });

  it('arms ids evaluated while stopped at the start of the next run, and only that one', () => {
    const { run, clock } = createRun();
    clock.cycle = null;
    const id = run.mint(new Set());
    run.arm();
    run.describe(id, 4, 0);
    expect(run.isPending(id)).toBe(false);
    expect(cuePhase(run.get(id), 0)).toEqual({ kind: 'waiting', progress: 0 });

    clock.cycle = 6;
    clock.cycle = 8;
    expect(cuePhase(run.get(id), 8)).toEqual({ kind: 'ramping', progress: 0.5 });
    clock.restart();
    expect(run.get(id)).toBe(SETTLED);
  });

  it('drops armed cues when the transport stops or restarts', () => {
    const { run, clock } = createRun();
    const id = run.mint(new Set());
    run.arm();
    run.describe(id, 1, 0);

    clock.cycle = null;
    run.get(id);
    clock.cycle = 0.2;

    expect(run.get(id)).toBe(SETTLED);
  });

  it('drops armed cues when the transport restarts unseen', () => {
    const { run, clock } = createRun();
    const id = run.mint(new Set());
    run.arm();
    run.describe(id, 1, 0);

    clock.cycle = null;
    clock.cycle = 0.2;

    expect(run.get(id)).toBe(SETTLED);
  });

  it('drops armed cues when the clock jumps while running, keeping pending ones', () => {
    const { run, clock } = createRun();
    const armed = run.mint(new Set());
    run.arm();
    run.describe(armed, 1, 4);
    const pending = run.mint(new Set());

    clock.restart();

    expect(run.get(armed)).toBe(SETTLED);
    expect(run.isPending(pending)).toBe(true);
  });
});

describe('cuePhase', () => {
  const cue = { armedAt: 10, len: 2, align: 4 };

  it('counts down to the boundary, then through the ramp', () => {
    expect(cuePhase(cue, 11)).toEqual({ kind: 'waiting', progress: 0.5 });
    expect(cuePhase(cue, 12.5)).toEqual({ kind: 'ramping', progress: 0.25 });
    expect(cuePhase(cue, 14)).toEqual({ kind: 'settled' });
    expect(cuePhase(SETTLED, 0)).toEqual({ kind: 'settled' });
  });

  it('waits with an empty arc until an unaligned change starts', () => {
    expect(cuePhase({ armedAt: 12, len: 2, align: 0 }, 11.9)).toEqual({ kind: 'waiting', progress: 0 });
  });
});

function armAt(cycle, create) {
  transport.cycle = cycle;
  const created = create(cueRun.mint(new Set()));
  cueRun.arm();
  return created;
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

const onsets = (pat, begin, end) =>
  pat
    .queryArc(begin, end)
    .filter((hap) => hap.hasOnset())
    .map((hap) => [hap.whole.begin.valueOf(), hap.value]);

describe('go', () => {
  beforeEach(() => {
    setCpsFunc(() => 0);
    setTime(() => transport.cycle);
    setIsStarted(true);
  });
  afterEach(() => setIsStarted(false));

  it('plays the first cycle of the pattern once, from the aligned start', () => {
    const pat = armAt(5.5, (id) => go(4, sequence('a', 'b'), id));
    expect(onsets(pat, 0, 16)).toEqual([
      [8, 'a'],
      [8.5, 'b'],
    ]);
  });

  it('runs time transforms of the pattern in its own time', () => {
    const pat = armAt(5.5, (id) => go(4, sequence('a', 'b', 'c', 'd').slow(2), id));
    expect(onsets(pat, 0, 16)).toEqual([
      [8, 'a'],
      [8.5, 'b'],
    ]);
  });

  it('plays a single empty event to chain controls on', () => {
    const pat = armAt(0.25, (id) => go(id).s('crash'));
    expect(onsets(pat, 0, 4)).toEqual([[0.25, { s: 'crash' }]]);
    expect(pat.queryArc(0.5, 0.5)[0].whole.end.valueOf()).toBe(1.25);
  });

  it('works as a mask', () => {
    const pat = sequence('a', 'b').mask(armAt(1.5, (id) => go(2, id)));
    expect(onsets(pat, 0, 4)).toEqual([
      [2, 'a'],
      [2.5, 'b'],
    ]);
  });

  it('plays nothing without an id', () => {
    expect(go(0, sequence('a')).queryArc(0, 4)).toEqual([]);
  });

  it('settles once it starts', () => {
    const id = armAt(1, (id) => go(2, id) && id);
    expect(cuePhase(cueRun.get(id), 1.5).kind).toBe('waiting');
    expect(cuePhase(cueRun.get(id), 2).kind).toBe('settled');
  });

  it('rejects malformed arguments', () => {
    expect(() => go(-1)).toThrow(/go\(\) expects align/);
    expect(() => go(1, sequence('a'), 2)).toThrow(/go\(\) got too many/);
  });
});
