import { getCps, getIsStarted, getTime } from './schedulerState.mjs';
import { Pattern, pure, reify, signal } from '@strudel/pattern';

const LOOKAHEAD_SECONDS = 0.1;
const ID_LENGTH = 4;

export const CUE_ID_SOURCE = `#[0-9a-z]{${ID_LENGTH}}`;
const idRegex = new RegExp(`^${CUE_ID_SOURCE}$`);

export const SETTLED = Object.freeze({ armedAt: -Infinity, at: -Infinity, len: 0 });

/**
 * Whether a value looks like a cue id the editor writes into the code, e.g. '#k3x9'
 * @param {*} value
 * @returns {boolean}
 */
export function isCueId(value) {
  return typeof value === 'string' && idRegex.test(value);
}

/**
 * The cycle a change armed at `cycle` is due at. With align 0 the change is due as soon as the scheduler can play it.
 * @param {number} cycle
 * @param {number} align
 * @returns {number}
 */
export function nextBoundary(cycle, align) {
  return align > 0 ? Math.ceil(cycle / align) * align : cycle;
}

/**
 * How far a cue's ramp has come at `cycle`, from 0 before it starts to 1 once it settles
 * @param {{ at: number, len: number }} cue
 * @param {number} cycle
 * @returns {number}
 */
export function cueProgress(cue, cycle) {
  if (cycle < cue.at) {
    return 0;
  }
  return cue.len > 0 ? Math.min(1, (cycle - cue.at) / cue.len) : 1;
}

/**
 * Where a cue stands at `cycle`, for the editor widget
 * @param {{ armedAt: number, at: number, len: number }} cue
 * @param {number} cycle
 * @returns {{ kind: 'waiting' | 'ramping', progress: number } | { kind: 'settled' }}
 */
export function cuePhase(cue, cycle) {
  if (cycle < cue.at) {
    return { kind: 'waiting', progress: Math.max(0, (cycle - cue.armedAt) / (cue.at - cue.armedAt)) };
  }
  if (cycle < cue.at + cue.len) {
    return { kind: 'ramping', progress: cueProgress(cue, cycle) };
  }
  return { kind: 'settled' };
}

/**
 * Timing of pending `enter`/`exit` ramps for the current uninterrupted transport run, keyed by the ids
 * the editor writes into the code. Ids minted in this page session are never minted again.
 */
export class CueRun {
  /**
   * Creates a run with no cues pending
   * @param {object} clock `now()` gives the cycle a change can safely start at, null while stopped
   * @param {function(): number} random
   */
  constructor(clock, random) {
    this.isMinting = false;
    this._clock = clock;
    this._random = random;
    this._minted = new Set();
    this._fresh = new Set();
    this._cues = new Map();
    this._wasStarted = false;
  }

  /**
   * Mints an id not used before in this page session nor present in the code
   * @param {Set<string>} taken ids already present in the code
   * @returns {string}
   */
  mint(taken) {
    let id;
    do {
      id = `#${Math.floor(this._random() * 36 ** ID_LENGTH)
        .toString(36)
        .padStart(ID_LENGTH, '0')}`;
    } while (this._minted.has(id) || taken.has(id));
    this._minted.add(id);
    this._fresh.add(id);
    return id;
  }

  /**
   * Whether an id minted in this session has already been armed
   * @param {string} id
   * @returns {boolean}
   */
  isClaimed(id) {
    return this._minted.has(id) && !this._fresh.has(id);
  }

  /**
   * Starts timing a freshly minted id on its first evaluation; later evaluations keep the original timing
   * @param {string} id
   * @param {number} len
   * @param {number} align
   */
  arm(id, len, align) {
    if (!this._fresh.delete(id)) {
      return;
    }
    const now = this._syncTransport();
    if (now !== null) {
      this._cues.set(id, { armedAt: now, at: nextBoundary(now, align), len });
    }
  }

  /**
   * The timing of an id, settled when it is unknown or the transport restarted
   * @param {string} id
   * @returns {{ armedAt: number, at: number, len: number }}
   */
  get(id) {
    this._syncTransport();
    return this._cues.get(id) ?? SETTLED;
  }

  /**
   * Cycle numbers restart with the transport, so pending changes settle on every start/stop
   * @returns {number | null} the cycle a change can safely start at, null while stopped
   */
  _syncTransport() {
    const now = this._clock.now();
    const isStarted = now !== null;
    if (isStarted !== this._wasStarted) {
      this._cues.clear();
      this._wasStarted = isStarted;
    }
    return now;
  }
}

const schedulerClock = {
  now: () => (getIsStarted() ? getTime() + LOOKAHEAD_SECONDS * getCps() : null),
};

export const cueRun = new CueRun(schedulerClock, Math.random);

function assertCycles(name, param, value) {
  if (typeof value !== 'number' || !(value >= 0)) {
    throw new Error(`${name}() expects ${param} as a number of cycles, got ${value}`);
  }
}

// the editor appends the id after whichever arguments are written, so the arguments are parsed by count, not position
function cueSignal(name, shape, args) {
  const id = typeof args.at(-1) === 'string' ? args.at(-1) : undefined;
  const [len = 1, align = 0, ...extra] = id === undefined ? args : args.slice(0, -1);
  if (extra.length) {
    throw new Error(`${name}() got too many arguments`);
  }
  assertCycles(name, 'len', len);
  assertCycles(name, 'align', align);
  if (id !== undefined && !isCueId(id)) {
    throw new Error(`${name}() id must look like '#k3x9', got ${id}`);
  }

  cueRun.arm(id, len, align);
  return signal((t) => shape(cueProgress(cueRun.get(id), Number(t))));
}

const rising = (progress) => progress;
const falling = (progress) => 1 - progress;

/**
 * A signal that rises from 0 to 1 over `len` cycles, starting when the code is evaluated, or on the next
 * multiple of `align` cycles after that. The editor writes an id into the call on first evaluation, and
 * a bare `enter` becomes a call, so the start is remembered across evaluations. Without an id it stays at 1.
 *
 * `enter2`, `enter4`, `enter8`, `enter16`, `enter24` and `enter32` are shorthands with `len` fixed, taking only `align`.
 *
 * @name enter
 * @tags signals
 * @param {number} [len] cycles to rise over, 0 to jump
 * @param {number} [align] cycles to align the start to, e.g. 4 for the next 4-cycle boundary, 0 to start right away
 * @param {string} [id] written by the editor
 * @returns {Pattern}
 * @example
 * note("c2 eb2").s("sawtooth").lpf(enter4.rangex(200, 4000))
 * @example
 * stack(
 *   s("bd*4, hh*8").mask(exit(0, 4)),
 *   s("bd*8, hh*16").mask(enter(0, 4)),
 * )
 */
export function enter(len, align, id) {
  return cueSignal('enter', rising, [...arguments]);
}

/**
 * Like `enter`, but falls from 1 to 0. Without an id it stays at 0.
 *
 * `exit2`, `exit4`, `exit8`, `exit16`, `exit24` and `exit32` are shorthands with `len` fixed, taking only `align`.
 *
 * @name exit
 * @tags signals
 * @param {number} [len] cycles to fall over, 0 to jump
 * @param {number} [align] cycles to align the start to, e.g. 4 for the next 4-cycle boundary, 0 to start right away
 * @param {string} [id] written by the editor
 * @returns {Pattern}
 * @example
 * // fade out by closing the filter over 4 cycles, with the gain following 2 cycles behind
 * note("c2 eb2 g2 bb2").s("sawtooth").lpf(2000)
 *   .mul(lp(exit4)).mul(gain(exit4.late(2)))
 */
export function exit(len, align, id) {
  return cueSignal('exit', falling, [...arguments]);
}

const shorthand =
  (name, shape, len) =>
  (...args) =>
    cueSignal(name, shape, [len, ...args]);

export const enter2 = shorthand('enter2', rising, 2);
export const enter4 = shorthand('enter4', rising, 4);
export const enter8 = shorthand('enter8', rising, 8);
export const enter16 = shorthand('enter16', rising, 16);
export const enter24 = shorthand('enter24', rising, 24);
export const enter32 = shorthand('enter32', rising, 32);
export const exit2 = shorthand('exit2', falling, 2);
export const exit4 = shorthand('exit4', falling, 4);
export const exit8 = shorthand('exit8', falling, 8);
export const exit16 = shorthand('exit16', falling, 16);
export const exit24 = shorthand('exit24', falling, 24);
export const exit32 = shorthand('exit32', falling, 32);

/**
 * Plays the first cycle of a pattern once, starting when the code is evaluated, or on the next multiple
 * of `align` cycles after that. The pattern's own cycle 0 lands on that start, so `slow`, `fast` and the
 * like work inside `go`, but not after it. Without a pattern it plays a single empty event, to chain
 * controls on. The editor writes an id into the call on first evaluation, and a bare `go` becomes a call,
 * so it fires only once across evaluations. Without an id it plays nothing.
 *
 * @name go
 * @tags signals
 * @param {number} [align] cycles to align the start to, e.g. 4 for the next 4-cycle boundary, 0 to start right away
 * @param {Pattern} [pat] what to play, defaults to a single empty event
 * @param {string} [id] written by the editor
 * @returns {Pattern}
 * @example
 * go(4, s("bd sd [bd bd] cp"))
 * @example
 * go.s("crash")
 */
export function go(align, pat, id) {
  return playOnce([...arguments]);
}

function playOnce(args) {
  const id = isCueId(args.at(-1)) ? args.at(-1) : undefined;
  const [align = 0, pat = pure({}), ...extra] = id === undefined ? args : args.slice(0, -1);
  if (extra.length) {
    throw new Error('go() got too many arguments');
  }
  assertCycles('go', 'align', align);

  cueRun.arm(id, 0, align);
  const firstCycle = reify(pat).filterHaps((hap) => hap.whole?.begin.gte(0) && hap.whole.begin.lt(1));
  return new Pattern((state) => {
    const { at } = cueRun.get(id);
    return at === -Infinity ? [] : firstCycle.late(at).query(state);
  });
}

export const CUE_FUNCTION_NAMES = [
  'go',
  'enter',
  'enter2',
  'enter4',
  'enter8',
  'enter16',
  'enter24',
  'enter32',
  'exit',
  'exit2',
  'exit4',
  'exit8',
  'exit16',
  'exit24',
  'exit32',
];
