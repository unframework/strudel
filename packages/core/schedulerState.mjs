/*
schedulerState.mjs - Module to pipe out various parameters from the scheduler for global consumption
Copyright (C) 2026 Strudel contributors - see <https://codeberg.org/uzu/strudel/src/branch/main/packages/core/schedulerState.mjs>
This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU Affero General Public License for more details. You should have received a copy of the GNU Affero General Public License along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

let time;
let cpsFunc;
let pattern;
let scheduleFunc;
let isStarted;
let run = null;
let runStartCycle = null;

/**
 * Get the current cycle time as a number
 * @global
 * @name getTime
 * @tags internals
 * @returns {number}
 */
export function getTime() {
  if (!time) {
    throw new Error('no time set! use setTime to define a time source');
  }
  return time();
}

/**
 * define how the cycle time should be computed
 * @global
 * @param {function():number} func
 * @tags internals
 */
export function setTime(func) {
  time = func;
}

let clockTime;
/**
 * Get the current clock time in seconds (onSchedule time)
 * @global
 * @name getClockTime
 * @tags internals
 * @returns {number}
 */
export function getClockTime() {
  if (!clockTime) {
    throw new Error('no clockTime set! use setClockTime to define a time source');
  }
  return clockTime();
}

/**
 * define how the clock time should be computed
 * @global
 * @param {function():number} func
 */
export function setClockTime(func) {
  clockTime = func;
}

/**
 * define how Cycles per seconds are computed
 * @global
 * @tags internals
 * @param {function():number} func
 */
export function setCpsFunc(func) {
  cpsFunc = func;
}

/**
 * Get the current cycles per second
 * @global
 * @name getCps
 * @tags internals
 * @returns {number}
 */
export function getCps() {
  return cpsFunc?.();
}

/**
 * Set the currently running pattern
 * @param {Pattern} pat
 */
export function setPattern(pat) {
  pattern = pat;
}

/**
 * Get the currently running pattern
 * @returns {Pattern}
 */
export function getPattern() {
  return pattern;
}

/**
 * Set the function that applies a function for a given time and cps
 * @param {function(Pattern,number,number)} func
 */
export function setScheduleFunc(func) {
  scheduleFunc = func;
}

/**
 * Gets the function that applies a function for a given time and cps
 * @returns {function(Pattern,number,number)} taking a Pattern, the current time and cps as inputs
 */
export function getScheduleFunc() {
  return scheduleFunc;
}

/**
 * start/stop the scheduler
 * @param {boolean | undefined} val
 * @param {number} [startCycle] the cycle the run starts playing from
 */
export function setIsStarted(val, startCycle = 0) {
  isStarted = !!val;
  run?.abort();
  run = isStarted ? new AbortController() : null;
  runStartCycle = isStarted ? startCycle : null;
}

/**
 * Begin a new run while started, e.g. when the scheduler re-anchors to an external clock that jumped
 * @param {number} startCycle the cycle the new run starts playing from
 */
export function restartRun(startCycle) {
  if (isStarted) {
    setIsStarted(true, startCycle);
  }
}

/**
 * The uninterrupted cycle timeline in progress, aborted when the timeline restarts
 * @returns {AbortSignal | null} null while stopped
 */
export function getRunSignal() {
  return run?.signal ?? null;
}

/**
 * The cycle the run in progress started playing from
 * @returns {number | null} null while stopped
 */
export function getRunStartCycle() {
  return runStartCycle;
}

/**
 * Has the scheduler started?
In the repl, this returns true only after the full pattern code has successfully executed without errors, including any prebake files, or if the scheduler was already running from a previous pattern update.
 * @returns {boolean}
 */
export function getIsStarted() {
  return isStarted;
}

let clockSourceFunc;
let clockSource = null;
let wakeFunc;
let transport = {};

/**
 * Register how the scheduler adopts a clock source, handing it any source set before it registered
 * @param {function(?object)} func
 */
export function setClockSourceFunc(func) {
  clockSourceFunc = func;
  func(clockSource);
}

/**
 * Follow an external clock source, or pass null to return to the internal clock
 * @param {object|null} source
 * @returns {*}
 */
export function setClockSource(source) {
  clockSource = source ?? null;
  return clockSourceFunc?.(clockSource);
}

/**
 * Register how the scheduler is woken for an immediate tick
 * @param {function()} func
 */
export function setWakeFunc(func) {
  wakeFunc = func;
}

/**
 * Ask the scheduler to tick now, e.g. after an external clock jumped
 * @returns {*}
 */
export function wakeScheduler() {
  return wakeFunc?.();
}

/**
 * Register the scheduler's start and pause functions for external transport control
 * @param {{start: function(), pause: function()}} funcs
 */
export function setTransportFuncs(funcs) {
  transport = funcs;
}

/**
 * Start the scheduler from an external transport
 * @returns {*}
 */
export function startScheduler() {
  return transport.start?.();
}

/**
 * Pause the scheduler from an external transport
 * @returns {*}
 */
export function pauseScheduler() {
  return transport.pause?.();
}
