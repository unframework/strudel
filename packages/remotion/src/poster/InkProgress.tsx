import { useMemo } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { useWaveform, type Waveform } from '../waveform';
import { TICK_PX } from './InkScope';
import { TITLE_WHITE } from './palette';

const COLUMN_PX = 2;
const BORDER_PX = 2;
/** Slice peaks at these percentiles map to the box's bottom and to most of its height. */
const PEAK_PERCENTILE = { quiet: 0.05, typical: 0.9 };
const HEADROOM = 0.85;

/**
 * Loudest peak within each of `count` equal slices of the whole track, spread from the quiet slices up to the typical
 * ones and soft-clipped above.
 */
function overviewLevels(waveform: Waveform, count: number) {
  const peaks = Array.from({ length: count }, (_, slice) => {
    const first = Math.floor((slice / count) * waveform.columnCount);
    const end = Math.max(first + 1, Math.floor(((slice + 1) / count) * waveform.columnCount));
    let peak = 0;
    for (let column = first; column < end; column++) peak = Math.max(peak, waveform.columns[column * 2]);
    return peak;
  });
  const sorted = [...peaks].sort((a, b) => a - b);
  const at = (percentile: number) => sorted[Math.floor((count - 1) * percentile)];
  const floor = at(PEAK_PERCENTILE.quiet);
  const span = Math.max(1, at(PEAK_PERCENTILE.typical) - floor);
  return peaks.map((peak) => HEADROOM * Math.tanh(Math.max(0, peak - floor) / span));
}

type Swing = { x: number; level: number };

/**
 * Whole-track peak envelope mirrored about the middle of a ruled box with ticks outside its sides. Elapsed time is a
 * solid block of ink with the envelope cut out of it, upcoming time is the envelope alone in ink.
 */
export const InkProgress = ({ width, height }: { width: number; height: number }) => {
  const waveform = useWaveform();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const columnCount = Math.floor(width / COLUMN_PX);
  const levels = useMemo(() => waveform && overviewLevels(waveform, columnCount), [waveform, columnCount]);
  if (!levels) return null;

  const playheadX = (frame / durationInFrames) * width;
  const swings = levels.map((level, i) => ({ x: (i + 0.5) * COLUMN_PX, level }));
  const split = swings.findIndex(({ x }) => x >= playheadX);
  const elapsed = split === -1 ? swings : swings.slice(0, split);
  const upcoming = split === -1 ? [] : swings.slice(split);
  const playheadLevel = (upcoming[0] ?? elapsed[elapsed.length - 1]).level;
  const playheadEdge = { x: playheadX, level: playheadLevel };

  const half = height / 2;
  const envelope = (points: Swing[]) => {
    const top = points.map(({ x, level }) => `${x},${half * (1 - level)}`);
    const bottom = points.map(({ x, level }) => `${x},${half * (1 + level)}`).reverse();
    return `M${[...top, ...bottom].join('L')}Z`;
  };
  const elapsedEnvelope = envelope([{ x: 0, level: (elapsed[0] ?? playheadEdge).level }, ...elapsed, playheadEdge]);
  const upcomingEnvelope = envelope([playheadEdge, ...upcoming, { x: width, level: levels[levels.length - 1] }]);

  return (
    <svg width={width} height={height} style={{ display: 'block', overflow: 'visible' }}>
      <path d={`M0,0H${playheadX}V${height}H0Z${elapsedEnvelope}`} fill={TITLE_WHITE} fillRule="evenodd" />
      <path d={upcomingEnvelope} fill={TITLE_WHITE} />
      <rect width={width} height={height} fill="none" stroke={TITLE_WHITE} strokeWidth={BORDER_PX} />
      <path d={`M${-TICK_PX},${half}H0M${width},${half}h${TICK_PX}`} stroke={TITLE_WHITE} strokeWidth={BORDER_PX} />
    </svg>
  );
};
