import { getPlayingCycle, getRunSignal } from '@strudel/core';
import { Deck } from './deck.mjs';
import { ControllerSession } from './session.mjs';
import { Surface } from './surface.mjs';

const CHANNEL = 1;
const STORAGE_KEY = 'linectrl-controls';

const clock = { now: getPlayingCycle, run: getRunSignal };

function createStorage() {
  if (typeof localStorage === 'undefined') {
    let values = {};
    return { load: () => values, save: (next) => (values = next) };
  }
  return {
    load: () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}'),
    save: (values) => localStorage.setItem(STORAGE_KEY, JSON.stringify(values)),
  };
}

async function openMidiInput(device) {
  const { enableWebMidi } = await import('@strudel/midi');
  const { MidiInput } = await import('@strudel/midi/input.mjs');
  await enableWebMidi();
  return new MidiInput(device);
}

export const deck = new Deck(createStorage(), clock);

const outsideEvaluation = AbortSignal.abort();
let evaluationSignal = outsideEvaluation;

/**
 * Lifetime of the controls declared now, already aborted outside an evaluation
 * @returns {AbortSignal}
 */
export function getEvaluationSignal() {
  return evaluationSignal;
}

/**
 * Declares controls read by the evaluation in progress until its signal aborts
 * @param {AbortSignal} signal ends when a later evaluation succeeds or this one fails
 * @returns {void}
 */
export function beginEvaluation(signal) {
  evaluationSignal = signal;
}

/**
 * Stops declaring controls once the evaluation in progress ends either way
 * @returns {void}
 */
export function endEvaluation() {
  evaluationSignal = outsideEvaluation;
}

const surface = new Surface(deck, clock, CHANNEL);

export const controller = new ControllerSession(deck, surface, openMidiInput);
