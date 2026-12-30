import { ref, refsChanged, registerSiteFunctions, withMount } from '@strudel/core';

export interface SliderModel {
  type: 'slider';
  min: number;
  max: number;
  step?: number;
  get(): number;
  set(value: number): void;
}

export function slider(value: number, min = 0, max = 1, step?: number) {
  let current = value;
  return withMount(
    ref(() => current),
    (): SliderModel => ({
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

registerSiteFunctions('slider');
