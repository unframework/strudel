import { expect, it } from 'vitest';
import { saw, SiteMounts } from '@strudel/core';
import '../inline-plot.mjs';

it('mounts a plot per call without marking the plotted pattern', () => {
  const sites = new SiteMounts(new AbortController().signal);
  const plotted = sites.site(4, 11, saw._plot());
  sites.site(20, 45, saw._plot1({ width: 300 }));
  sites.site(50, 53, saw);

  expect(sites.mounts).toMatchObject([
    { from: 4, to: 11, model: { type: 'plot', width: 128, height: 32 } },
    { from: 20, to: 45, model: { type: 'plot', width: 300, height: 32 } },
  ]);
  expect(plotted.queryArc(0.5, 0.5)[0].value).toBe(0.5);
});
