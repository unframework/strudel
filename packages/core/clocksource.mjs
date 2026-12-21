/*
clocksource.mjs - helpers for following an external clock (e.g. MIDI clock) in the Cyclist scheduler
Copyright (C) 2026 Strudel contributors - see <https://codeberg.org/uzu/strudel/src/branch/main/packages/core/clocksource.mjs>
This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU Affero General Public License for more details. You should have received a copy of the GNU Affero General Public License along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { logger } from '@strudel/pattern';

// a clock source exposes: cycleAt(time), timeAt(cycle), isRunning(now), optional isStopped(),
// and fields cps, generation (bumped on every jump), jumpCycle, catchup (seconds)
// optional setCps(cps) makes it the tempo target for setcps/setcpm

/**
 * Pick the cycle to (re)anchor the scheduler at: the source's recent jump target if it is still within its catchup window, else the source's current cycle
 * @param {object} source clock source
 * @param {number} now current time in seconds
 * @returns {number}
 */
export function anchorCycle(source, now) {
  const here = source.cycleAt(now);
  const jump = source.jumpCycle;
  if (jump === undefined) {
    return here;
  }
  const jumpAge = now - source.timeAt(jump);
  if (jumpAge > (source.catchup ?? 0)) {
    return here;
  }
  if (jump < here) {
    logger(`[cyclist] external clock jumped back to cycle ${jump.toFixed(2)}`);
  }
  return jump;
}

/**
 * Schedule time for an onset: as-is when far enough ahead, nudged to the minimum latency when slightly late, or undefined when already past
 * @param {number} targetTime onset time in seconds
 * @param {number} now current time in seconds
 * @param {number} minLatency minimum scheduling latency in seconds
 * @returns {number|undefined}
 */
export function catchUpTime(targetTime, now, minLatency) {
  if (targetTime - now > minLatency) {
    return targetTime;
  }
  if (targetTime >= now) {
    return now + minLatency;
  }
  return undefined;
}
