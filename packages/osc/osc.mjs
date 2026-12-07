/*
osc.mjs - <short description TODO>
Copyright (C) 2022 Strudel contributors - see <https://codeberg.org/uzu/strudel/src/branch/main/packages/osc/osc.mjs>
This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU Affero General Public License for more details. You should have received a copy of the GNU Affero General Public License along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { logger, register } from '@strudel/core';
import { ensureMinimalOutput, getClockBridge } from '@strudel/webaudio';
import { parseControlsFromHap } from './controls.mjs';

export { decayToDirtSize, parseControlsFromHap } from './controls.mjs';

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
