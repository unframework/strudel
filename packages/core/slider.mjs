import { ref } from '@strudel/pattern';
import { refsChanged } from './aftertouch.mjs';
import { registerSiteFunctions, withMount } from './sites.mjs';

// not exported from the index: importing this replaces the slider rewrite of the transpiler
registerSiteFunctions('slider');

/**
 * Pattern of a value that the slider mounted at its call site can change while it plays
 * @param {number} value
 * @param {number} [min=0]
 * @param {number} [max=1]
 * @param {number} [step]
 * @returns {Pattern}
 * @private
 * @noAutocomplete
 */
export function slider(value, min = 0, max = 1, step) {
  let current = value;
  return withMount(
    ref(() => current),
    () => ({
      type: 'slider',
      min,
      max,
      step,
      get: () => current,
      set(next) {
        current = next;
        refsChanged();
      },
    }),
  );
}
