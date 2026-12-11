/*
fraction.mjs - <short description TODO>
Copyright (C) 2022 Strudel contributors - see <https://codeberg.org/uzu/strudel/src/branch/main/packages/core/fraction.mjs>
This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU Affero General Public License for more details. You should have received a copy of the GNU Affero General Public License along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import Fraction from 'fraction.js';
import { TimeSpan } from './timespan.mjs';
import { removeUndefineds } from './util.mjs';

// Returns the start of the cycle.
Fraction.prototype.sam = function () {
  return this.floor();
};

// Returns the start of the next cycle.
Fraction.prototype.nextSam = function () {
  return this.sam().add(1);
};

// Returns a TimeSpan representing the begin and end of the Time value's cycle
Fraction.prototype.wholeCycle = function () {
  return new TimeSpan(this.sam(), this.nextSam());
};

// The position of a time value relative to the start of its cycle.
Fraction.prototype.cyclePos = function () {
  return this.sub(this.sam());
};

Fraction.prototype.lt = function (other) {
  return this.compare(other) < 0;
};

Fraction.prototype.gt = function (other) {
  return this.compare(other) > 0;
};

Fraction.prototype.lte = function (other) {
  return this.compare(other) <= 0;
};

Fraction.prototype.gte = function (other) {
  return this.compare(other) >= 0;
};

Fraction.prototype.eq = function (other) {
  return this.compare(other) == 0;
};

Fraction.prototype.ne = function (other) {
  return this.compare(other) != 0;
};

Fraction.prototype.max = function (other) {
  return this.gt(other) ? this : other;
};

Fraction.prototype.maximum = function (...others) {
  others = others.map((x) => new Fraction(x));
  return others.reduce((max, other) => other.max(max), this);
};

Fraction.prototype.min = function (other) {
  return this.lt(other) ? this : other;
};

Fraction.prototype.mulmaybe = function (other) {
  return other !== undefined ? this.mul(other) : undefined;
};

Fraction.prototype.divmaybe = function (other) {
  return other !== undefined ? this.div(other) : undefined;
};

Fraction.prototype.addmaybe = function (other) {
  return other !== undefined ? this.add(other) : undefined;
};

Fraction.prototype.submaybe = function (other) {
  return other !== undefined ? this.sub(other) : undefined;
};

Fraction.prototype.show = function (/* excludeWhole = false */) {
  // return this.toFraction(excludeWhole);
  return this.s * this.n + '/' + this.d;
};

Fraction.prototype.or = function (other) {
  return this.eq(0) ? other : this;
};

const maxDenominator = 1e7;

// fraction.js number parsing, with each one-sided run of Stern–Brocot steps taken as one jump
const fractionFromNumber = (x) => {
  const sign = x < 0 ? -1n : 1n;
  x = Math.abs(x);

  let scale = 1;
  if (x >= 1) {
    scale = 10 ** Math.floor(1 + Math.log10(x));
    x /= scale;
  }

  let [lowN, lowD, highN, highD] = [0, 1, 1, 1];
  let [n, d] = [0, 1];
  while (lowD <= maxDenominator && highD <= maxDenominator) {
    const mediant = (lowN + highN) / (lowD + highD);
    if (x === mediant) {
      if (lowD + highD <= maxDenominator) {
        [n, d] = [lowN + highN, lowD + highD];
      } else if (highD > lowD) {
        [n, d] = [highN, highD];
      } else {
        [n, d] = [lowN, lowD];
      }
      break;
    }

    if (x > mediant) {
      const run = Math.min(
        Math.floor((x * lowD - lowN) / (highN - x * highD)) - 2,
        Math.floor((maxDenominator - lowD) / highD) - 1,
      );
      if (run > 0) {
        lowN += run * highN;
        lowD += run * highD;
      }
      lowN += highN;
      lowD += highD;
    } else {
      const run = Math.min(
        Math.floor((highN - x * highD) / (x * lowD - lowN)) - 2,
        Math.floor((maxDenominator - highD) / lowD) - 1,
      );
      if (run > 0) {
        highN += run * lowN;
        highD += run * lowD;
      }
      highN += lowN;
      highD += lowD;
    }
    [n, d] = lowD > maxDenominator ? [highN, highD] : [lowN, lowD];
  }

  return Fraction(sign * BigInt(n) * BigInt(scale), BigInt(d));
};

const fraction = (n) => {
  if (typeof n === 'number' && Number.isFinite(n) && !Number.isInteger(n)) {
    return fractionFromNumber(n);
  }
  return Fraction(n);
};

export const gcd = (...fractions) => {
  fractions = removeUndefineds(fractions);
  if (fractions.length === 0) {
    return undefined;
  }

  return fractions.reduce((gcd, fraction) => gcd.gcd(fraction), fraction(1));
};

export const lcm = (...fractions) => {
  fractions = removeUndefineds(fractions);
  if (fractions.length === 0) {
    return undefined;
  }
  const x = fractions.pop();
  return fractions.reduce(
    (lcm, fraction) => (lcm === undefined || fraction === undefined ? undefined : lcm.lcm(fraction)),
    x,
  );
};

export const isFraction = (x) => x instanceof Fraction;

fraction._original = Fraction;

export default fraction;

// "If you concern performance, cache Fraction.js objects and pass arrays/objects.“
// -> tested memoized version, but it's slower than unmemoized, even with repeated evaluation
/* const memo = {};
const memoizedFraction = (n) => {
  if (typeof n === 'number') {
    n = String(n);
  }
  if (memo[n] !== undefined) {
    return memo[n];
  }
  memo[n] = Fraction(n);
  return memo[n];
}; */
