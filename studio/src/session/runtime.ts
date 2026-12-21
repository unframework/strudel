import * as core from '@strudel/core';
import { transpiler } from '@strudel/transpiler';
import type { Runtime } from './session.ts';

let runtimePromise: Promise<Runtime> | undefined;

async function load(): Promise<Runtime> {
  await core.evalScope(core, import('@strudel/mini'), import('@strudel/tonal'));

  return {
    createRepl(transport, output, onUpdateState) {
      const repl = core.repl({
        onSchedule: output.onSchedule,
        getTime: transport.clock.now,
        transpiler,
        onUpdateState,
      });
      repl.scheduler.setClockSource(transport);
      transport.subscribe(() => repl.scheduler.wake());

      return {
        evaluate: (code) => repl.evaluate(code),
        mute: () => void repl.setPattern(core.silence, false),
      };
    },
  };
}

export const loadRuntime = () => (runtimePromise ??= load());
