/*
cyclist.mjs - event scheduler for a single strudel instance. for multi-instance scheduler, see - see <https://codeberg.org/uzu/strudel/src/branch/main/packages/core/neocyclist.mjs>
Copyright (C) 2022 Strudel contributors - see <https://codeberg.org/uzu/strudel/src/branch/main/packages/core/cyclist.mjs>
This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU Affero General Public License for more details. You should have received a copy of the GNU Affero General Public License along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import createClock from './zyklus.mjs';
import { errorLogger, logger } from '@strudel/pattern';
import { anchorCycle, catchUpTime } from './clocksource.mjs';

export class Cyclist {
  constructor({
    interval,
    onSchedule,
    onTrigger,
    onToggle,
    onRestart,
    onError,
    getTime,
    latency = 0.1,
    setInterval,
    clearInterval,
    beforeStart,
  }) {
    if (onTrigger) {
      throw new Error(
        'onTrigger has been dropped. use onSchedule(hap, time, cps) instead, see https://codeberg.org/uzu/strudel/pulls/2138',
      );
    }
    this.started = false;
    this.beforeStart = beforeStart;
    this.cps = 0.5;
    this.checkpoint = {
      // new checkpoints are created when there's a change in cps
      cycles: 0, // number of cycles when cps was changed
      seconds: 0, // clock phase when cps was changed
    };
    this.num_ticks_since_checkpoint = 0;
    this.lastTick = 0; // absolute time when last tick (clock callback) happened
    this.lastBegin = 0; // query begin of last tick
    this.lastEnd = 0; // query end of last tick
    this.runStart = 0;
    this.getTime = getTime; // get absolute time
    this.onToggle = onToggle;
    this.onRestart = onRestart;
    this.onSchedule = onSchedule;
    this.onError = onError;
    this.latency = latency; // fixed trigger time offset
    this.clockSource = null;
    this.clockGeneration = undefined;
    this.clockInCharge = false;
    this.clockStarted = false;
    this.clockOffset = 0; // external cycle at (re)start, so the pattern counts from ~0
    this.warnedExternalCps = false;
    this.clock = createClock(
      getTime,
      // called slightly before each cycle
      (phase, duration, _, t) => {
        if (this.clockSource) {
          this.externalTick(phase, duration, t);
        } else {
          this.internalTick(phase, duration, t);
        }
      },
      interval, // duration of each cycle
      0.1,
      0.1,
      setInterval,
      clearInterval,
    );
  }
  internalTick(phase, duration, t) {
    if (this.num_ticks_since_checkpoint === 0) {
      this.checkpoint = {
        cycles: this.lastEnd,
        seconds: phase,
      };
    }
    this.num_ticks_since_checkpoint++;

    try {
      let begin = this.lastEnd;
      this.lastBegin = begin;
      let end = this.checkpoint.cycles + this.num_ticks_since_checkpoint * duration * this.cps;
      this.lastEnd = end;
      this.lastTick = phase;

      if (phase < t) {
        // avoid querying haps that are in the past anyway
        console.log(`skip query: too late`);
        return;
      }

      const tickEndTime = phase + duration;

      let cpsChanged = false;
      do {
        cpsChanged = false;

        // query the pattern for events
        const haps = this.pattern
          .queryArc(begin, end, { _cps: this.cps, cyclist: 'cyclist' })
          .filter((hap) => hap.hasOnset() || hap.context.processParts)
          // Sort the haps based on their onset, so cps changes within the
          // tick duration happen in the correct order.
          .sort((a, b) => {
            const aBegin = a.part.begin;
            const bBegin = b.part.begin;
            // If haps happen at the same time, trigger the haps that cause
            // cps changes first, so the durations of the simultaneous haps
            // are adjusted accordingly.
            if (aBegin.eq(bBegin)) {
              if (a.value.cps !== undefined) {
                return b.value.cps !== undefined ? 0 : -1;
              }
              if (b.value.cps !== undefined) {
                return 1;
              }
              return 0;
            }
            return aBegin.sub(bBegin);
          });

        haps.forEach((hap) => {
          const targetTime = this.checkpointTimeAt(hap.part.begin);
          if (tickEndTime < targetTime) {
            // If the targetTime exceeds the tickEndTime, this means
            // the cps has slowed down, and the latter haps from the query
            // no longer fall within the window of the current tick.
            // They'll be scheduled during the next tick.
            return;
          }
          this.onSchedule?.(hap, targetTime + this.latency, hap.value.cps ?? this.cps);
          if (hap.value.cps !== undefined && this.cps != hap.value.cps) {
            cpsChanged = true;
            this.cps = hap.value.cps;
            this.num_ticks_since_checkpoint = 0;
            this.checkpoint = {
              cycles: hap.part.begin,
              seconds: targetTime,
            };
          }
        });

        // If there are any haps in the query that trigger changes to the
        // cps that result in the pattern speeding up, the current cycle end
        // may not capture all the haps that need to be scheduled.
        // If this is the case, we repeat the query + scheduling with a
        // newly calculated end time.
        // This process can repeat multiple times until no additional
        // changes to the cps are triggered.
        // In practice, this doesn't happen more than once during a tick.
        if (cpsChanged) {
          begin = end;
          const remainingSecondsSinceCheckpoint = tickEndTime - this.checkpoint.seconds;
          const remainingCycles = remainingSecondsSinceCheckpoint * this.cps;
          end = this.checkpoint.cycles + remainingCycles;
          this.lastEnd = end;
          if (end < begin) {
            // If the new end is before the old end this means the track
            // slowed down, so we don't need to schedule additional haps.
            // Otherwise, schedule the remaining events.
            break;
          }
        }
      } while (cpsChanged);
    } catch (e) {
      errorLogger(e);
      this.onError?.(e);
    }
  }
  externalTick(phase, duration, t) {
    const source = this.clockSource;
    const now = this.getTime();

    if (!source.isRunning(now)) {
      if (source.isStopped?.()) {
        this.clockInCharge = false; // held: don't query or advance
        return;
      }
      if (this.clockInCharge) {
        logger('[cyclist] external clock lost, back on internal clock', 'warning');
        this.clockInCharge = false;
        this.clockGeneration = undefined;
        this.num_ticks_since_checkpoint = 0;
      }
      if (!this.clockStarted) {
        return; // armed, waiting for the external transport to start — stay silent
      }
      this.internalTick(phase, duration, t);
      return;
    }

    try {
      this.clockInCharge = true;
      this.clockStarted = true;
      this.cps = source.cps;

      if (source.generation !== this.clockGeneration) {
        this.clockGeneration = source.generation;
        const anchor = anchorCycle(source, now);
        this.clockOffset = Math.floor(anchor);
        this.lastEnd = anchor - this.clockOffset;
        this.runStart = this.lastEnd;
        this.onRestart?.(this.runStart);
      }

      const begin = this.lastEnd;
      const end = Math.max(begin, source.cycleAt(phase + duration) - this.clockOffset);
      this.lastBegin = begin;
      this.lastEnd = end;
      this.lastTick = phase;

      const haps = this.pattern
        .queryArc(begin, end, { _cps: source.cps, cyclist: 'cyclist' })
        .filter((hap) => hap.hasOnset() || hap.context.processParts);

      haps.forEach((hap) => {
        const targetTime = this.timeAt(hap.part.begin);
        const when = catchUpTime(targetTime, this.getTime(), this.clock.minLatency);
        if (when === undefined) {
          return;
        }
        this.onSchedule?.(hap, when, source.cps);
      });
    } catch (e) {
      errorLogger(e);
      this.onError?.(e);
    }
  }
  setClockSource(source) {
    source = source ?? null;
    if (source === this.clockSource) {
      return;
    }
    if (source) {
      this.clockSource = source;
      this.clockGeneration = undefined;
      this.clockInCharge = false;
      this.clockStarted = false;
      this.clockOffset = 0;
      this.warnedExternalCps = false;
      logger('[cyclist] following external clock');
      this.wake();
      return;
    }
    const lastCps = this.clockSource?.cps;
    this.clockSource = null;
    this.clockInCharge = false;
    if (Number.isFinite(lastCps) && lastCps > 0) {
      this.cps = lastCps;
    }
    this.num_ticks_since_checkpoint = 0;
    logger('[cyclist] back to internal clock');
  }
  wake() {
    if (!this.started || !this.clockSource) {
      return;
    }
    this.clock.tick?.();
  }
  // seconds at a cycle on the internal clock, before latency
  checkpointTimeAt(cycle) {
    return (cycle - this.checkpoint.cycles) / this.cps + this.checkpoint.seconds;
  }
  timeAt(cycle) {
    if (this.clockInCharge && this.clockSource) {
      return this.clockSource.timeAt(cycle + this.clockOffset) + this.latency;
    }
    return this.checkpointTimeAt(cycle) + this.latency;
  }
  now() {
    if (!this.started) {
      return 0;
    }
    if (this.clockInCharge && this.clockSource) {
      return this.clockSource.cycleAt(this.getTime()) - this.clockOffset;
    }
    const secondsSinceLastTick = this.getTime() - this.lastTick - this.clock.duration;
    return this.lastBegin + secondsSinceLastTick * this.cps; // + this.clock.minLatency;
  }
  setStarted(v) {
    this.started = v;
    this.onToggle?.(v, this.runStart);
  }
  async start() {
    await this.beforeStart?.();
    this.checkpoint = {
      cycles: 0,
      seconds: 0,
    };
    this.num_ticks_since_checkpoint = 0;
    this.clockGeneration = undefined;
    this.clockInCharge = false;
    if (!this.pattern) {
      throw new Error('Scheduler: no pattern set! call .setPattern first.');
    }
    logger('[cyclist] start');
    this.runStart = this.lastEnd;
    this.clock.start();
    this.setStarted(true);
  }
  pause() {
    logger('[cyclist] pause');
    this.clock.pause();
    this.setStarted(false);
  }
  stop() {
    logger('[cyclist] stop');
    this.clock.stop();
    this.lastEnd = 0;
    this.clockInCharge = false;
    this.setStarted(false);
  }
  async setPattern(pat, autostart = false) {
    this.pattern = pat;
    if (autostart && !this.started) {
      await this.start();
    }
  }
  setCps(cps = 0.5) {
    if (this.clockSource?.setCps) {
      this.clockSource.setCps(cps);
      this.cps = cps;
      return;
    }
    if (this.clockInCharge) {
      if (!this.warnedExternalCps) {
        logger('[cyclist] setcps ignored while following external clock', 'warning');
        this.warnedExternalCps = true;
      }
      return;
    }
    if (this.cps === cps) {
      return;
    }
    this.cps = cps;
    this.num_ticks_since_checkpoint = 0;
  }
  log(begin, end, haps) {
    const onsets = haps.filter((h) => h.hasOnset());
    console.log(`${begin.toFixed(4)} - ${end.toFixed(4)} ${Array(onsets.length).fill('I').join('')}`);
  }
}
