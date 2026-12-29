import * as core from '@strudel/core';
import { transpiler } from '@strudel/transpiler';
import type { ActiveHap, Repl, Runtime } from './session.ts';

const toActiveHap = (hap: core.Hap): ActiveHap => ({
  begin: hap.whole!.begin.valueOf(),
  locations: hap.context.locations!.map(({ start, end }) => ({ from: start, to: end })),
  color: hap.value?.color,
  markcss: hap.value?.markcss,
});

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
          if (pattern === undefined) return undefined;
          if (live === handle && !repl.scheduler.started) await repl.start();
          return { locations: repl.state.miniLocations.map(([from, to]) => ({ from, to })) };
        },
        queryHaps() {
          const { started, pattern } = repl.scheduler;
          if (!started || pattern === undefined) return [];
          const now = repl.scheduler.now();
          return pattern
            .queryArc(now, now)
            .filter((hap) => hap.whole !== undefined && hap.context.locations !== undefined && hap.isActive(now))
            .map(toActiveHap);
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
