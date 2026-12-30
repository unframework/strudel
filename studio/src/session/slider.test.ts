import { SiteMounts } from '@strudel/core';
import { transpiler } from '@strudel/transpiler';
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { slider, type SliderModel } from './slider.ts';

const valueAt = (pattern: object, cycle: number) =>
  (pattern as { queryArc(b: number, e: number): { value: unknown }[] }).queryArc(cycle, cycle + 1)[0].value;

test('transpiled slider calls mount at their call site', () => {
  const code = 's("bd").gain(slider(0.5, 0, 2))';
  const { output } = transpiler(code, { injectSites: true, emitWidgets: false, addReturn: false, wrapAsync: false });

  assert.match(output, /__site\(13, 30, slider\(0.5, 0, 2\)\)/);
});

test('the pattern follows the mounted model', () => {
  const sites = new SiteMounts(new AbortController().signal);
  const pattern = sites.site(13, 30, slider(0.5, 0, 2));
  const model = sites.mounts[0].model as SliderModel;

  assert.deepEqual([model.type, model.get(), model.min, model.max], ['slider', 0.5, 0, 2]);
  assert.equal(valueAt(pattern, 0), 0.5);

  model.set(1.25);
  assert.equal(model.get(), 1.25);
  assert.equal(valueAt(pattern, 1), 1.25);
});
