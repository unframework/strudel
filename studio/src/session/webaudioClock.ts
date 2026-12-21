import { setAudioContext } from '@strudel/webaudio';
import type { Clock } from './session.ts';

let clock: Clock | undefined;

function create(): Clock {
  const context = setAudioContext(new AudioContext());
  return { now: () => context.currentTime, activate: () => void context.resume() };
}

export const getWebaudioClock = () => (clock ??= create());
