import * as core from '@strudel/core';
import { transpiler } from '@strudel/transpiler';
import {
  aliasBank,
  getAudioContext,
  initAudio,
  registerSynthSounds,
  registerZZFXSounds,
  samples,
  webaudioOutput,
} from '@strudel/webaudio';
import type { Engine } from './session.ts';

const doughSamples = 'https://raw.githubusercontent.com/felixroos/dough-samples/main';
const uzuDrumkit = 'https://raw.githubusercontent.com/tidalcycles/uzu-drumkit/main';
const todepondSamples = 'https://raw.githubusercontent.com/todepond/samples/main';

async function loadScopeAndSounds() {
  await Promise.all([
    core.evalScope(core, import('@strudel/mini'), import('@strudel/tonal'), import('@strudel/webaudio')),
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
}

export function createWebaudioEngine(): Engine {
  const loading = loadScopeAndSounds();
  let audio: Promise<void> | undefined;

  return {
    boot() {
      audio ??= getAudioContext()
        .resume()
        .then(() => initAudio());
      return Promise.all([audio, loading]).then(() => {});
    },
    createRepl(onUpdateState) {
      return core.repl({
        onSchedule: webaudioOutput,
        getTime: () => getAudioContext().currentTime,
        transpiler,
        onUpdateState,
      });
    },
  };
}
