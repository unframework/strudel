import { getCps, getIsStarted, getTime } from './schedulerState.mjs';

const LOOKAHEAD_SECONDS = 0.1;

/**
 * The cycle playing now
 * @returns {number | null} null while stopped
 */
export function getPlayingCycle() {
  return getIsStarted() ? getTime() : null;
}

/**
 * The earliest cycle a change can start at without landing inside notes already scheduled
 * @returns {number | null} null while stopped
 */
export function getSchedulableCycle() {
  return getIsStarted() ? getTime() + LOOKAHEAD_SECONDS * getCps() : null;
}

/**
 * The cycle a change made at `cycle` is due at, for something aligned to `align` cycles
 * @param {number} cycle
 * @param {number} align 0 for immediate
 * @returns {number}
 */
export function nextBoundary(cycle, align) {
  return align > 0 ? Math.ceil(cycle / align) * align : cycle;
}
