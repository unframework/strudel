import { getOscTimestamp, sendOscFrame } from './osc.mjs';
import { DEFAULT_VIS_PORT, evalMessages, highlightMessage } from './vis-protocol.mjs';

const RESEND_SECONDS = 30;

export const DEFAULT_VIS_TARGET = `127.0.0.1:${DEFAULT_VIS_PORT}`;

let target = parseVisTarget(DEFAULT_VIS_TARGET); // as seen from the bridge
let isSourceFeedEnabled = false;
let published = null;
let resendTimer;

export function parseVisTarget(text) {
  const [host, port = String(DEFAULT_VIS_PORT)] = text.split(':');
  if (!host || !/^\d+$/.test(port)) throw new Error(`[vis] expected host:port, got "${text}"`);
  return { host, port: Number(port) };
}

export function createVisEval(source, miniLocations) {
  const locations = miniLocations.map(([start, end]) => [start, end]);
  return {
    evalId: Math.random().toString(36).slice(2, 10),
    source,
    locations,
    indexOf: new Map(locations.map(([start, end], index) => [`${start}:${end}`, index])),
  };
}

export const hapLocationIndices = (visEval, hap) => [
  ...new Set(
    (hap.context.locations ?? [])
      .map(({ start, end }) => visEval.indexOf.get(`${start}:${end}`))
      .filter((index) => index !== undefined),
  ),
];

const toTarget = (message) => ({ ...message, ...target });

async function sendPublished() {
  if (!isSourceFeedEnabled || !published) return;
  for (const message of evalMessages(published)) {
    await sendOscFrame(toTarget(message));
  }
}

export function setVisTarget(next) {
  if (next.host === target.host && next.port === target.port) return;
  target = next;
  sendPublished();
}

export function setVisSourceFeed(isEnabled) {
  if (isEnabled === isSourceFeedEnabled) return;
  isSourceFeedEnabled = isEnabled;
  sendPublished();
}

export function publishVisEval(source, miniLocations) {
  published = createVisEval(source, miniLocations);
  resendTimer ??= setInterval(sendPublished, RESEND_SECONDS * 1000);
  sendPublished();
}

export async function visSchedule(hap, targetTime, cps) {
  if (!isSourceFeedEnabled || !published) return;
  const indices = hapLocationIndices(published, hap);
  if (!indices.length) return;
  const timestamp = getOscTimestamp(targetTime);
  if (!timestamp) return;
  const message = highlightMessage(published.evalId, hap.duration.valueOf() / cps, indices);
  await sendOscFrame({ ...toTarget(message), timestamp });
}

export const withVisSchedule = (pattern) => pattern.onSchedule(visSchedule, false);
