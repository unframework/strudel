/*
osc.mjs - <short description TODO>
Copyright (C) 2022 Strudel contributors - see <https://codeberg.org/uzu/strudel/src/branch/main/packages/osc/osc.mjs>
This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU Affero General Public License for more details. You should have received a copy of the GNU Affero General Public License along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { logger, parseNumeral, register, isNote, noteToMidi, clamp } from '@strudel/core';
import { ensureMinimalOutput, getClockBridge } from '@strudel/webaudio';

const DIRT_REVERB_LOOP_SECONDS = 0.25;
const DIRT_REVERB_MEAN_DEPTH_JITTER = 0.025;
const DIRT_REVERB_MAX_SIZE = 0.95;

// inverts dirt_reverb's `size.linexp(0, 1, 0.01, 0.98)` loop gain
export function decayToDirtSize(seconds) {
  const loopGain = Math.pow(10, (-3 * DIRT_REVERB_LOOP_SECONDS) / seconds);
  const depth = loopGain - DIRT_REVERB_MEAN_DEPTH_JITTER;
  if (!(depth > 0.01)) return 0;
  return clamp(Math.log(depth / 0.01) / Math.log(98), 0, DIRT_REVERB_MAX_SIZE);
}

export const DEFAULT_OSC_URL = 'ws://localhost:8080';
let oscUrl = DEFAULT_OSC_URL;

let connection; // Promise<OSC>
function connect() {
  if (!connection) {
    const url = oscUrl;
    const pending = new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      ws.addEventListener('open', (event) => {
        logger(`[osc] websocket connected to ${url}`);
        resolve(ws);
      });
      ws.addEventListener('close', (event) => {
        logger(`[osc] websocket closed`);
        connection === pending && (connection = undefined); // allows new connection afterwards
        console.log('[osc] disconnected');
        reject('OSC connection closed');
      });
      ws.addEventListener('error', (err) => reject(err));
    }).catch((err) => {
      connection === pending && (connection = undefined);
      throw new Error(`Could not connect to OSC server at ${url}. Is it running?`);
    });
    connection = pending;
  }
  return connection;
}

export function setOscUrl(url) {
  if (url === oscUrl) return;
  oscUrl = url;
  const stale = connection;
  connection = undefined;
  stale?.then(
    (ws) => ws.close(),
    () => {},
  );
}

export function parseControlsFromHap(hap, cps) {
  hap.ensureObjectValue();
  const cycle = hap.wholeOrPart().begin.valueOf();
  const delta = hap.duration.valueOf() / cps;
  const valued = Object.entries(hap.value).filter(([, value]) => value != null);
  const controls = { cps, cycle, delta, ...Object.fromEntries(valued) };
  // make sure n and note are numbers
  controls.n && (controls.n = parseNumeral(controls.n));
  if (typeof controls.note !== 'undefined') {
    if (isNote(controls.note)) {
      controls.midinote = noteToMidi(controls.note, controls.octave || 3);
    } else {
      controls.midinote = parseNumeral(controls.note);
    }
  }
  const roomDecay = controls.roomsize ?? controls.size;
  roomDecay != null && (controls.size = decayToDirtSize(parseNumeral(roomDecay)));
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

let timeOrigin = performance.timeOrigin;

function getOscTimestamp(targetTime) {
  const timeMs = getClockBridge().getPerformanceTime(targetTime);
  if (!timeMs) {
    logger('[osc] clockbridge not ready');
    return undefined;
  }
  // when the system sleeps while the browser is open, performance.now() doesnt tick
  // .. which means performance.timeOrigin + performance.now() doesnt land in the present
  const deprivation = timeOrigin + performance.now() - Date.now();
  if (Math.abs(deprivation) > 20) {
    console.log(`[osc] snap with ${(deprivation / 1000).toFixed(2)}s deprivation`);
    // shift time after microsleep
    timeOrigin -= deprivation;
  }
  return timeOrigin + timeMs;
}

export async function oscOutput(hap, targetTime, cps = 1) {
  const ws = await connect();
  const ts = getOscTimestamp(targetTime);
  if (!ts) {
    return;
  }

  const controls = parseControlsFromHap(hap, cps);
  const keyvals = Object.entries(controls).flat();
  const msg = { address: '/dirt/play', args: keyvals, timestamp: ts };

  if ('oschost' in hap.value) {
    msg.oschost = hap.value.oschost;
  }
  if ('oscport' in hap.value) {
    msg.oscport = hap.value.oscport;
  }

  ws.send(JSON.stringify(msg));
}

export async function superdirtOutput(hap, targetTime, cps = 1) {
  const ws = await connect();
  const ts = getOscTimestamp(targetTime);
  if (!ts) {
    return;
  }

  const controls = parseControlsFromHap(hap, cps);

  const oschost = hap.value.oschost ?? '127.0.0.1';
  const oscport = hap.value.oscport ?? 57120;
  const bushost = oschost;
  const busport = 57110;

  // send SuperDirt bus/control messages first
  for (const [key, busIdVal] of Object.entries(controls)) {
    if (key.startsWith('^')) {
      ws.send(
        JSON.stringify({
          oschost: bushost,
          oscport: busport,
          address: '/c_set',
          args: busIdVal,
          timestamp: ts,
        }),
      );
      // so they aren't sent with trigger messages
      delete controls[key];
    }
  }

  // only trigger samples on haps that actually begin here
  if (hap.hasOnset()) {
    const keyvals = Object.entries(controls).flat();
    ws.send(
      JSON.stringify({
        oschost,
        oscport,
        address: '/dirt/play',
        args: keyvals,
        timestamp: ts,
      }),
    );
  }
}

/**
 *
 * Sends each hap as an OSC message, which can be picked up by SuperCollider or any other OSC-enabled software.
 * For more info, read [MIDI & OSC in the docs](https://strudel.cc/learn/input-output/)
 *
 * @name osc
 * @tags external_io
 * @memberof Pattern.prototype
 * @returns {Pattern}
 */
export const osc = register('osc', (pat) => {
  ensureMinimalOutput();
  return pat.onSchedule(oscOutput);
});
export const superdirt = register('superdirt', (pat) => {
  ensureMinimalOutput();
  return pat._processParts().onSchedule(superdirtOutput);
});
