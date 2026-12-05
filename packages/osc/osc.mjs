/*
osc.mjs - <short description TODO>
Copyright (C) 2022 Strudel contributors - see <https://codeberg.org/uzu/strudel/src/branch/main/packages/osc/osc.mjs>
This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU Affero General Public License for more details. You should have received a copy of the GNU Affero General Public License along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { logger, parseNumeral, register, isNote, noteToMidi, ClockCollator, clamp } from '@strudel/core';

const DIRT_REVERB_LOOP_SECONDS = 0.25;
const DIRT_REVERB_MEAN_DEPTH_JITTER = 0.025;
const DIRT_REVERB_MAX_SIZE = 0.95;
// split on ':' by dirt-patches' duck
const COLON_LIST_CONTROLS = ['duckorbit', 'duckonset', 'duckattack', 'duckdepth'];
const TOUCH_INTERVAL_MS = 20;

// REPLs sharing a SuperDirt all count touch ids from 0
const touchSession = Math.random().toString(36).slice(2, 8);
const touchKey = (touchid) => `${touchSession}:${touchid}`;

// inverts dirt_reverb's `size.linexp(0, 1, 0.01, 0.98)` loop gain
export function decayToDirtSize(seconds) {
  const loopGain = Math.pow(10, (-3 * DIRT_REVERB_LOOP_SECONDS) / seconds);
  const depth = loopGain - DIRT_REVERB_MEAN_DEPTH_JITTER;
  if (!(depth > 0.01)) return 0;
  return clamp(Math.log(depth / 0.01) / Math.log(98), 0, DIRT_REVERB_MAX_SIZE);
}

export const DEFAULT_OSC_URL = 'ws://localhost:8080';
let oscUrl = DEFAULT_OSC_URL;

const RETRY_MS = 1000;

let connection; // Promise<WebSocket>
let retryAt = 0;
let isOutageLogged = false;

function connect() {
  if (!connection) {
    const url = oscUrl;
    const pending = new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      let isOpen = false;
      ws.addEventListener('open', () => {
        isOpen = true;
        isOutageLogged = false;
        logger(`[osc] websocket connected to ${url}`);
        resolve(ws);
      });
      ws.addEventListener('close', () => {
        connection === pending && (connection = undefined);
        isOpen && logger(`[osc] websocket closed`);
        reject(new Error(`Could not connect to OSC server at ${url}. Is it running?`));
      });
    });
    connection = pending;
  }
  return connection;
}

export function setOscUrl(url) {
  if (url === oscUrl) return;
  oscUrl = url;
  retryAt = 0;
  isOutageLogged = false;
  const stale = connection;
  connection = undefined;
  stale?.then(
    (ws) => ws.close(),
    () => {},
  );
}

function convertToDirtUnits(controls) {
  if (typeof controls.note !== 'undefined') {
    if (isNote(controls.note)) {
      controls.midinote = noteToMidi(controls.note, controls.octave || 3);
    } else {
      controls.midinote = parseNumeral(controls.note);
    }
  }
  const roomDecay = controls.roomsize ?? controls.size;
  roomDecay != null && (controls.size = decayToDirtSize(parseNumeral(roomDecay)));
}

export function parseControlsFromHap(hap, cps) {
  hap.ensureObjectValue();
  const cycle = hap.wholeOrPart().begin.valueOf();
  const delta = hap.duration.valueOf() / cps;
  const valued = Object.entries(hap.value).filter(([, value]) => value != null);
  const controls = Object.assign({ cps, cycle, delta }, Object.fromEntries(valued));
  // make sure n and note are numbers
  controls.n && (controls.n = parseNumeral(controls.n));
  controls.bank && (controls.s = controls.bank + controls.s);
  convertToDirtUnits(controls);
  // speed adjustment for CPS is handled on the DSP side in superdirt and pattern side in Strudel,
  // so we need to undo the adjustment before sending the message to superdirt.
  controls.unit === 'c' && controls.speed != null && (controls.speed = controls.speed / cps);
  // superdough reverses the buffer for negative speed, so begin and end count from the sample's end,
  // while superdirt keeps them as forward positions; mirror them so both play the same slice.
  if (controls.speed < 0 && (controls.begin != null || controls.end != null)) {
    const { begin = 0, end = 1 } = controls;
    Object.assign(controls, { begin: 1 - end, end: 1 - begin });
  }
  const channels = controls.channels;
  channels != undefined && (controls.channels = JSON.stringify(channels));
  controls.touchid != null && (controls.touchid = touchKey(controls.touchid));
  COLON_LIST_CONTROLS.forEach((key) => Array.isArray(controls[key]) && (controls[key] = controls[key].join(':')));
  return dropUnencodable(controls);
}

const isEncodable = (value) => Number.isFinite(value) || typeof value === 'string' || typeof value === 'boolean';

function dropUnencodable(controls) {
  const [encodable, dropped] = [true, false].map((keep) =>
    Object.entries(controls).filter(([, value]) => isEncodable(value) === keep),
  );
  dropped.length &&
    logger(
      `[osc] dropped unencodable controls: ${dropped.map(([key, value]) => `${key}=${value}`).join(', ')}`,
      'warning',
    );
  return Object.fromEntries(encodable);
}

const collator = new ClockCollator({});

export const oscTimestamp = (currentTime, targetTime) => collator.calculateTimestamp(currentTime, targetTime) * 1000;

export async function sendOscFrame(frame) {
  if (performance.now() < retryAt) return;
  try {
    const ws = await connect();
    ws.send(JSON.stringify(frame));
  } catch (err) {
    retryAt = performance.now() + RETRY_MS;
    if (isOutageLogged) return;
    isOutageLogged = true;
    logger(`${err.message} Dropping OSC messages until it connects.`, 'error');
  }
}

export async function oscTrigger(hap, currentTime, cps = 1, targetTime) {
  const controls = parseControlsFromHap(hap, cps);
  const keyvals = Object.entries(controls).flat();
  const msg = { address: '/dirt/play', args: keyvals, timestamp: oscTimestamp(currentTime, targetTime) };

  if ('oschost' in hap.value) {
    msg['host'] = hap.value['oschost'];
  }
  if ('oscport' in hap.value) {
    msg['port'] = hap.value['oscport'];
  }
  await sendOscFrame(msg);
}

const pendingTouches = new Map();
let touchFlush;
let nextTouchFlush = 0;

async function flushTouches() {
  const touches = [...pendingTouches];
  pendingTouches.clear();
  touchFlush = undefined;
  nextTouchFlush = performance.now() + TOUCH_INTERVAL_MS;
  const ws = await connect();
  for (const [touchid, changes] of touches) {
    convertToDirtUnits(changes);
    const args = Object.entries(changes).filter(([, value]) => isEncodable(value));
    args.length && ws.send(JSON.stringify({ address: '/dirt/touch', args: [touchKey(touchid), ...args.flat()] }));
  }
}

// coalesces into at most one message per touch per interval, latest values winning
export function oscAftertouch(touchid, changes) {
  pendingTouches.set(touchid, { ...pendingTouches.get(touchid), ...changes });
  touchFlush ??= setTimeout(
    () => flushTouches().catch((err) => logger(`[osc] ${err.message}`, 'error')),
    Math.max(0, nextTouchFlush - performance.now()),
  );
}
oscTrigger.aftertouch = oscAftertouch;

/**
 *
 * Sends each hap as an OSC message, which can be picked up by SuperCollider or any other OSC-enabled software.
 * For more info, read [MIDI & OSC in the docs](https://strudel.cc/learn/input-output/)
 *
 * @name osc
 * @tags external_io
 * @memberof Pattern
 * @returns Pattern
 */
export const osc = register('osc', (pat) => pat.onTrigger(oscTrigger));
