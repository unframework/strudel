import { expect, it } from 'vitest';
import { SiteMounts } from '../sites.mjs';
import { slider } from '../slider.mjs';

it('the pattern follows its mount', () => {
  const sites = new SiteMounts(new AbortController().signal);
  const pattern = sites.site(13, 30, slider(0.5, 0, 2));
  const valueAt = (cycle) => pattern.queryArc(cycle, cycle + 1)[0].value;
  const mount = sites.mounts[0].model;

  expect(mount).toMatchObject({ type: 'slider', min: 0, max: 2 });
  expect([mount.get(), valueAt(0)]).toEqual([0.5, 0.5]);

  mount.set(1.25);
  expect([mount.get(), valueAt(1)]).toEqual([1.25, 1.25]);
});
