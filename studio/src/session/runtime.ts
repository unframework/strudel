import * as core from '@strudel/core';
import { mintCueIds, transpiler } from '@strudel/transpiler';
import { clearInterval, setInterval } from 'worker-timers';
import type { Repl, Runtime, ScheduledHap, Site } from './session.ts';

const toScheduledHap = (hap: core.Hap, version: number, time: number, cps: number): ScheduledHap | null =>
  hap.whole === undefined || hap.context.locations === undefined
    ? null
    : {
        version,
        start: time,
        end: time + hap.duration.valueOf() / cps,
        locations: hap.context.locations.map(({ start, end }) => ({ from: start, to: end })),
        color: hap.value?.color,
        markcss: hap.value?.markcss,
      };

function groupBySite(mounts: core.SiteMounts['mounts']): Site[] {
  const sites = new Map<string, Site>();
  for (const { from, to, model } of mounts) {
    const key = `${from}:${to}`;
    const site = sites.get(key) ?? { from, to, mounts: [] };
    site.mounts.push(model);
    sites.set(key, site);
  }
  return [...sites.values()];
}

let runtimePromise: Promise<Runtime> | undefined;

async function load(): Promise<Runtime> {
  await core.evalScope(
    core,
    import('@strudel/mini'),
    import('@strudel/tonal'),
    import('@strudel/linectrl'),
    import('@strudel/osc'),
    import('@strudel/dirt-patches'),
    import('@strudel/core/slider.mjs'),
    import('@strudel/draw/inline-plot.mjs'),
    import('@strudel/tonal/inline-harmony.mjs'),
  );

  let live: Repl | null = null;

  return {
    prepare(code) {
      try {
        return mintCueIds(code).inserts;
      } catch (err) {
        if (err instanceof SyntaxError) return [];
        throw err;
      }
    },
    createRepl(transport, output, onScheduled) {
      if (live) throw new Error('previous repl is still live');

      const versions = new WeakMap<core.Pattern, number>();
      let lastVersion = 0;

      const repl = core.repl({
        onSchedule: output.onSchedule,
        onScheduled(hap, time, cps) {
          if (!hap.hasOnset()) return;
          const version = versions.get(repl.scheduler.pattern!)!;
          const scheduled = toScheduledHap(hap, version, time, cps);
          if (scheduled !== null) onScheduled(scheduled);
        },
        editPattern(pattern) {
          versions.set(pattern, ++lastVersion);
          return pattern;
        },
        getTime: transport.clock.now,
        setInterval,
        clearInterval,
        transpiler,
        injectSites: true,
      });
      repl.scheduler.setClockSource(transport);
      const unsubscribe = transport.subscribe(() => repl.scheduler.wake());

      const handle: Repl = {
        async evaluate(code) {
          const pattern = await repl.evaluate(code, false);
          if (pattern === undefined) throw repl.state.evalError;
          if (live === handle && !repl.scheduler.started) await repl.start();
          return {
            version: versions.get(pattern)!,
            locations: repl.state.miniLocations.map(([from, to]) => ({ from, to })),
            sites: groupBySite(repl.state.mounts),
          };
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
