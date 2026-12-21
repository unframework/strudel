import { evalScope } from '@strudel/core';
import {
  aliasBank,
  initAudio,
  registerSynthSounds,
  registerZZFXSounds,
  samples,
  webaudioOutput,
} from '@strudel/webaudio';
import type { Output } from './session.ts';
import { getWebaudioClock } from './webaudioClock.ts';

const doughSamples = 'https://raw.githubusercontent.com/felixroos/dough-samples/main';
const uzuDrumkit = 'https://raw.githubusercontent.com/tidalcycles/uzu-drumkit/main';
const todepondSamples = 'https://raw.githubusercontent.com/todepond/samples/main';

let outputPromise: Promise<Output> | undefined;

async function load(): Promise<Output> {
  const clock = getWebaudioClock();

  await Promise.all([
    evalScope(import('@strudel/webaudio')),
    initAudio(),
    registerSynthSounds(),
    registerZZFXSounds(),
    samples(`${doughSamples}/tidal-drum-machines.json`),
    samples(`${doughSamples}/piano.json`),
    samples(`${doughSamples}/Dirt-Samples.json`),
    samples(`${doughSamples}/vcsl.json`),
    samples(`${doughSamples}/mridangam.json`),
    samples(`${uzuDrumkit}/strudel.json`),
  ]);
  await aliasBank(`${todepondSamples}/tidal-drum-machines-alias.json`);

  return {
    onSchedule: webaudioOutput,
    activate: clock.activate,
  };
}

export const loadWebaudioOutput = () => (outputPromise ??= load());
