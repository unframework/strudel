import * as core from '@strudel/core';
import { transpiler } from '@strudel/transpiler';
import type { Repl, Runtime } from './session.ts';

let runtimePromise: Promise<Runtime> | undefined;

async function load(): Promise<Runtime> {
  await core.evalScope(core, import('@strudel/mini'), import('@strudel/tonal'), import('@strudel/linectrl'));

  let live: Repl | null = null;

  return {
    createRepl(transport, output, onUpdateState) {
      if (live) throw new Error('previous repl is still live');

      const repl = core.repl({
        onSchedule: output.onSchedule,
        getTime: transport.clock.now,
        transpiler,
        onUpdateState,
      });
      repl.scheduler.setClockSource(transport);
      const unsubscribe = transport.subscribe(() => repl.scheduler.wake());

      const handle: Repl = {
        async evaluate(code) {
          const pattern = await repl.evaluate(code, false);
          if (pattern !== undefined && live === handle && !repl.scheduler.started) await repl.start();
          return pattern;
        },
        dispose() {
          if (live !== handle) return;
          live = null;
          unsubscribe();
          repl.stop();
        },
      };
      live = handle;
      return handle;
    },
  };
}

export const loadRuntime = () => (runtimePromise ??= load());
