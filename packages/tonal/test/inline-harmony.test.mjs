import { expect, it } from 'vitest';
import { note, setTime, SiteMounts } from '@strudel/core';
import { mini } from '../../mini/mini.mjs';
import '../inline-harmony.mjs';

it('reads the harmony at the current time, keeping the object while nothing changes', () => {
  const sites = new SiteMounts(new AbortController().signal);
  sites.site(0, 1, note(mini('c4 e4 g4 b4'))._harmony({ root: mini('G') }));
  const { type, read } = sites.mounts[0].model;
  expect(type).toBe('harmony');

  setTime(() => 0);
  const first = read();
  expect([...first.used]).toEqual([0, 4, 7, 11]);
  expect([...first.sounding]).toEqual([0]);
  expect(first.scales[0].name).toBe('G:major');

  setTime(() => 0.1);
  expect(read()).toBe(first);
  setTime(() => 0.25);
  expect([...read().sounding]).toEqual([4]);
});

it('rejects options it cannot read while evaluating', () => {
  expect(() => note('c4')._harmony({ ref: 'Xyz' })).toThrow('harmony');
});
