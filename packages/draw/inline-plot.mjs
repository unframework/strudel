import { Fraction, getTime, Pattern, registerSiteFunctions, withMount } from '@strudel/core';
import { __plot, signalSampler } from './plot.mjs';

// not exported from the index: importing this replaces the plot widgets of @strudel/codemirror
registerSiteFunctions('_plot', '_plot1');

function withPlot(pattern, options) {
  const { width = 128, height = 32, cycles = 8, samples = width * 2 } = options;
  const sample = signalSampler(pattern, Fraction(cycles).div(samples));
  return withMount(new Pattern(pattern.query, pattern._steps), () => ({
    type: 'plot',
    width,
    height,
    draw: (ctx, theme) => __plot({ ...theme, ...options, ctx, time: getTime(), cycles, sample }),
  }));
}

Pattern.prototype._plot = function (options = {}) {
  return withPlot(this, options);
};

Pattern.prototype._plot1 = function (options = {}) {
  return withPlot(this, { min: 0, max: 1, ...options });
};
