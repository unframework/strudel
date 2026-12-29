import { describe, expect, it, vi } from 'vitest';
import { repl } from '../repl.mjs';
import { SiteMounts, withMount } from '../sites.mjs';

const mounting = (model) => withMount({}, () => model);

describe('SiteMounts', () => {
  it('records each mounting value once, at its innermost site', () => {
    const sites = new SiteMounts(new AbortController().signal);
    const value = mounting({ type: 'knob' });
    sites.site(10, 20, sites.site(12, 18, value));
    sites.site(30, 31, 42);
    expect(sites.mounts).toEqual([{ from: 12, to: 18, model: { type: 'knob' } }]);
  });

  it('hands the evaluation signal to the mount', () => {
    const { signal } = new AbortController();
    const mount = vi.fn(() => ({}));
    new SiteMounts(signal).site(0, 1, withMount({}, mount));
    expect(mount).toHaveBeenCalledWith(signal);
  });

  it('ignores sites reached after committing', () => {
    const sites = new SiteMounts(new AbortController().signal);
    sites.commit();
    sites.site(0, 1, mounting({}));
    expect(sites.mounts).toEqual([]);
  });
});

describe('repl with injectSites', () => {
  const createRepl = (injectSites) =>
    repl({
      getTime: () => 0,
      setInterval,
      clearInterval,
      injectSites,
      transpiler: (code, options) => ({ output: options.injectSites ? `__site(0, 1, ${code})` : code }),
    });

  it('keeps the mounts of the evaluation', async () => {
    globalThis.mountingValue = mounting({ type: 'knob' });
    const { evaluate, state } = createRepl(true);
    await evaluate('mountingValue', false);
    expect(state.mounts).toEqual([{ from: 0, to: 1, model: { type: 'knob' } }]);
    delete globalThis.mountingValue;
  });

  it('mounts nothing by default', async () => {
    globalThis.mountingValue = mounting({ type: 'knob' });
    const { evaluate, state } = createRepl(false);
    await evaluate('mountingValue', false);
    expect(state.mounts).toEqual([]);
    delete globalThis.mountingValue;
  });
});
