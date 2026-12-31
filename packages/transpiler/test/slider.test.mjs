import '@strudel/core/slider.mjs';
import { expect, it } from 'vitest';
import { transpiler } from '../index.mjs';

it('wraps slider calls in sites instead of giving them ids once slider is a site function', () => {
  const { output } = transpiler('s("bd").gain(slider(0.5, 0, 2))', { injectSites: true, simpleLocs: true });
  expect(output).toContain('__site(13, 30, slider(0.5, 0, 2))');
});
