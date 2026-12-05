import { keepRecordedPlots, plotValue } from '@strudel/draw';
import { plotSampleMessage, randomId } from './vis-protocol.mjs';

export const SAMPLES_PER_CYCLE = 16;
export const PLOT_TICK_MS = 50;
const PLOT_WIDGET_TYPES = ['_plot', '_plot1'];
const QUERY_WIDTH = 1 / (SAMPLES_PER_CYCLE * 1000);

export function inlinePlots(widgets) {
  const plotWidgets = widgets.filter(({ type }) => PLOT_WIDGET_TYPES.includes(type));
  const recorded = new Map(keepRecordedPlots(plotWidgets.map(({ id }) => id)).map((plot) => [plot.id, plot]));
  return plotWidgets
    .filter(({ id }) => recorded.has(id))
    .map(({ id, from, to }) => {
      const { pattern, key, min, max, lookback } = recorded.get(id);
      const sampleAt = (cycle) =>
        pattern.queryArc(cycle, cycle + QUERY_WIDTH).map((hap) => plotValue(hap.value, key) ?? NaN);
      return { from, end: to, min, max, lookback, sampleAt };
    });
}

export const NO_KEYED_PLOTS = { source: '', plots: [] };

function editedOffsets(oldSource, newSource) {
  const shorter = Math.min(oldSource.length, newSource.length);
  let prefix = 0;
  while (prefix < shorter && oldSource[prefix] === newSource[prefix]) prefix++;
  let suffix = 0;
  while (suffix < shorter - prefix && oldSource.at(-1 - suffix) === newSource.at(-1 - suffix)) suffix++;
  const changedEnd = oldSource.length - suffix;
  const shift = newSource.length - oldSource.length;
  return (offset) => (offset <= prefix ? offset : offset >= changedEnd ? offset + shift : undefined);
}

export function keyPlots(previous, source, plots) {
  const mapOffset = editedOffsets(previous.source, source);
  const expression = (text, { from, end }) => text.slice(from, end);
  const keys = plots.map(() => undefined);
  const claim = (key, isMatch) => {
    const index = plots.findIndex((plot, i) => keys[i] === undefined && isMatch(plot));
    if (index >= 0) keys[index] = key;
  };

  const [kept, displaced] = [[], []];
  previous.plots.forEach((old) => (mapOffset(old.end) === undefined ? displaced : kept).push(old));
  kept.forEach((old) => claim(old.key, ({ end }) => end === mapOffset(old.end)));
  displaced.forEach((old) => {
    const text = expression(previous.source, old);
    claim(old.key, (plot) => expression(source, plot) === text);
  });
  return plots.map((plot, i) => ({ ...plot, key: keys[i] ?? randomId() }));
}

export const plotSampleMessages = (plots, cycle) =>
  plots.map(({ key, sampleAt }) => plotSampleMessage(key, cycle, sampleAt(cycle)));

export class PlotClock {
  #scheduler;
  #nextStep = 0;

  constructor(scheduler) {
    this.#scheduler = scheduler;
  }

  dueSamples() {
    const scheduler = this.#scheduler;
    if (!scheduler.started) return [];
    const endStep = Math.ceil(scheduler.lastEnd * SAMPLES_PER_CYCLE);
    if (this.#nextStep > endStep) this.#nextStep = Math.ceil(scheduler.lastBegin * SAMPLES_PER_CYCLE);
    this.#nextStep = Math.max(this.#nextStep, endStep - SAMPLES_PER_CYCLE);

    const due = [];
    for (; this.#nextStep < endStep; this.#nextStep++) {
      const cycle = this.#nextStep / SAMPLES_PER_CYCLE;
      due.push({ cycle, targetTime: scheduler.timeAt(cycle) });
    }
    return due;
  }
}
