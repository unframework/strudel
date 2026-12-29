/*
fraction.test.mjs - <short description TODO>
Copyright (C) 2022 Strudel contributors - see <https://codeberg.org/uzu/strudel/src/branch/main/packages/core/test/fraction.test.mjs>
This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU Affero General Public License for more details. You should have received a copy of the GNU Affero General Public License along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import Fraction, { gcd } from '../fraction.mjs';
import { describe, it, expect } from 'vitest';

describe('gcd', () => {
  it('should work', () => {
    const F = Fraction._original;
    expect(gcd(F(1 / 6), F(1 / 4)).toFraction()).toEqual('1/12');
  });
});

describe('fraction', () => {
  const F = Fraction._original;
  const nearRatios = [0.1 + 0.2, 0.7 * 3, 0.9999999, 2.0000001, 1e-7, 1e-9, -0.30000000000000004, 123.456, Math.PI];

  it('converts numbers to the same ratios as fraction.js', () => {
    const numbers = [...nearRatios];
    for (let i = 1; i < 2000; i++) {
      const x = Math.sin(i) ** 2;
      numbers.push(x, x * 1000, x / 1000, Math.round(x * 1000) / 1000 + Math.cos(i) * 1e-12);
    }
    for (const x of numbers) {
      expect(Fraction(x).toFraction()).toEqual(F(x).toFraction());
    }
  });

  it('converts near-ratio numbers in bounded time', () => {
    const start = performance.now();
    for (let i = 0; i < 1000; i++) {
      nearRatios.forEach((x) => Fraction(x));
    }
    expect(performance.now() - start).toBeLessThan(100);
  });
});
