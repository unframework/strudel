import * as core from '@strudel/core';
import { transpiler } from '@strudel/transpiler';
import type { Runtime } from './session.ts';

let runtimePromise: Promise<Runtime> | undefined;

async function load(): Promise<Runtime> {
  await core.evalScope(core, import('@strudel/mini'), import('@strudel/tonal'));

  return {
    createRepl: (clock, output, onUpdateState) =>
      core.repl({ onSchedule: output.onSchedule, getTime: clock.now, transpiler, onUpdateState }),
  };
}

export const loadRuntime = () => (runtimePromise ??= load());
