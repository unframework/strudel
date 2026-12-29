import { Pattern, reify } from '@strudel/pattern';

const ABSENT = Symbol('no x source');
const FREQUENCY_FLOOR = 20;

/**
 * @typedef {object} Curve
 * @property {number} [neutral] value of a control the event doesn't set
 * @property {number} [floor] marks the curve exponential, clamping both ends to this
 */

/** @type {Map<string, Curve>} */
const curves = new Map();

/**
 * Registers how `x` moves controls, e.g. on a log scale for frequencies, and their neutral starting values
 * @param {Record<string, Curve>} entries keyed by canonical control name
 */
export function registerCurves(entries) {
  for (const [name, curve] of Object.entries(entries)) {
    curves.set(name, curve);
  }
}

registerCurves({
  cutoff: { neutral: 20000, floor: FREQUENCY_FLOOR },
  hcutoff: { neutral: FREQUENCY_FLOOR, floor: FREQUENCY_FLOOR },
  bandf: { floor: FREQUENCY_FLOOR },
  freq: { floor: FREQUENCY_FLOOR },
  gain: { neutral: 1 },
  postgain: { neutral: 1 },
  velocity: { neutral: 1 },
  pan: { neutral: 0.5 },
  speed: { neutral: 1 },
  room: { neutral: 0 },
  delay: { neutral: 0 },
  shape: { neutral: 0 },
  distort: { neutral: 0 },
});

function interpolateNumber(a, b, x, floor) {
  if (x === 0) {
    return a;
  }
  if (x === 1) {
    return b;
  }
  if (floor === undefined) {
    return a + (b - a) * x;
  }
  const lo = Math.max(a, floor);
  return lo * (Math.max(b, floor) / lo) ** x;
}

function interpolateField(a, b, x, curve) {
  if (a === undefined) {
    if (x === 0) {
      return undefined;
    }
    a = curve?.neutral ?? b;
  }
  if (typeof a !== 'number' || typeof b !== 'number') {
    return x < 0.5 ? a : b;
  }
  return interpolateNumber(a, b, x, curve?.floor);
}

/**
 * Moves each control of `target` from its value in `source` by `x`, 0 keeping the source and 1 landing on the target
 * @param {object} source
 * @param {object} target
 * @param {number} x
 * @returns {object}
 */
export function interpolateControls(source, target, x) {
  const result = { ...source };
  for (const [name, value] of Object.entries(target)) {
    const field = interpolateField(source[name], value, x, curves.get(name));
    if (field !== undefined) {
      result[name] = field;
    }
  }
  return result;
}

const isControls = (value) => typeof value === 'object' && value !== null;

const blend = (source, target, x) =>
  isControls(source) && isControls(target)
    ? interpolateControls(source, target, x)
    : interpolateField(source, target, x, undefined);

const settle = ({ source, target }, x) => (source === ABSENT ? target : blend(source, target, x));

const stashSource = (key) => (hap) => hap.setContext({ ...hap.context, [key]: { value: hap.value, live: hap.live } });

const pairWithSource = (key) => (hap) => {
  const { [key]: source = { value: ABSENT }, ...context } = hap.context;
  const targetLive = hap.live;
  const paired = hap.setContext(context).withValue((target) => ({ source: source.value, target }));
  if (!source.live) {
    return paired;
  }
  return paired.withLive(() => ({ source: source.live.read(), target: targetLive ? targetLive.read() : hap.value }));
};

/**
 * Replaces each event's controls with a target by degrees: `presence` 1 plays the events as they are and 0
 * plays the target, so `exit` moves a voice into the target and `enter` brings it out of it, as with `mgain`.
 * The target is a control pattern set onto the events, or a function of the pattern. `presence` is read at
 * each event's start.
 *
 * Frequencies (`lpf`, `hpf`, `bpf`, `freq` and the orbit filters) move on a log scale down to 20 Hz, and
 * land exactly on the target at 0. Controls the event doesn't set start from their neutral value, e.g.
 * `lpf` from 20000 and `gain` from 1, or jump to the target without one, and stay unset at 1. Plain numbers move
 * linearly and non-numeric values switch halfway. Events of the target that don't come from the pattern play as
 * they are.
 *
 * @name x
 * @tags signals
 * @param {Pattern | number} presence from 1 (own values) to 0 (target), clamped
 * @param {Pattern | function(Pattern): Pattern} target
 * @returns {Pattern}
 * @example
 * note("c2 eb2 g2 bb2").s("sawtooth").x(isaw.slow(4), lpf(100).gain(0))
 * @example
 * s("bd*4, hh*8").x("<1 .5 0>", (p) => p.lpf(300).room(0.6).late(1 / 16))
 */
Pattern.prototype.x = function (presence, target) {
  const key = Symbol('x source');
  const stashed = this.withHap(stashSource(key));
  const moved = typeof target === 'function' ? target(stashed) : stashed.set(target);
  return moved
    .withHap(pairWithSource(key))
    .fmap((pair) => (p) => settle(pair, 1 - Math.min(1, Math.max(0, p))))
    .appLeft(reify(presence));
};
