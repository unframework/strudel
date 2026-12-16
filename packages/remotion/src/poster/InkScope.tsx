import { useCurrentFrame } from 'remotion';
import { traceAt, useScope } from '../scope';
import { ORANGE, ORANGE_DIM, ORANGE_HOT } from './palette';

const AMPLITUDE = 0.42;
const TICKS_PER_SIDE = 5;
export const TICK_PX = 10;
/** Pen width at rest and at full swing: loud stretches lay down more ink. */
const STROKE_PX = { quiet: 2.5, loud: 6 };

/**
 * Oscilloscope trace drawn as ink on paper inside a ruled box with ticks outside its left and right edges: flat
 * orange stroke, thicker where the signal swings wide, with edges roughened by a fixed displacement field and spread
 * by blur-and-threshold.
 */
export const InkScope = ({ width, height }: { width: number; height: number }) => {
  const scope = useScope();
  const frame = useCurrentFrame();
  if (!scope) return null;

  const trace = traceAt(scope, frame);
  const levels = Array.from(trace, (point) => Math.tanh(point / scope.typicalPeak));
  const xAt = (index: number) => (index / (levels.length - 1)) * width;
  const yAt = (index: number) => height / 2 - levels[index] * AMPLITUDE * height;
  // log-paper spacing mirrored about the zero line: one tick on zero, then each half spread like a decade of
  // log paper, crowding toward and ending on the box edges
  const ticksPerHalf = (TICKS_PER_SIDE - 1) / 2;
  const ticks = [
    0,
    ...Array.from({ length: ticksPerHalf }, (_, i) => Math.log10(1 + (9 * (i + 1)) / ticksPerHalf)),
  ].flatMap((offset) => (offset ? [-offset, offset] : [0]).map((side) => (height / 2) * (1 + side)));

  return (
    <svg width={width} height={height} style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        <filter id="ink" x="-5%" y="-20%" width="110%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.08" numOctaves={2} seed={7} result="grain" />
          <feDisplacementMap in="SourceGraphic" in2="grain" scale={3} xChannelSelector="R" yChannelSelector="G" />
          <feGaussianBlur stdDeviation={0.8} />
          <feComponentTransfer>
            <feFuncA type="linear" slope={3} intercept={-0.6} />
          </feComponentTransfer>
        </filter>
        {/* box-shaped falloff: an ellipse with the box's own proportions, so it stretches as wide as the box */}
        <radialGradient
          id="ink-falloff"
          gradientUnits="userSpaceOnUse"
          cx={width / 2}
          cy={height / 2}
          r={width / 2}
          gradientTransform={`translate(0 ${height / 2}) scale(1 ${height / width}) translate(0 ${-height / 2})`}
        >
          <stop offset={0} stopColor={ORANGE_HOT} />
          <stop offset={0.55} stopColor={ORANGE} />
          <stop offset={1} stopColor={ORANGE_DIM} />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={width} height={height} fill="none" stroke="url(#ink-falloff)" strokeWidth={3} />
      <line
        x1={0}
        y1={height / 2}
        x2={width}
        y2={height / 2}
        stroke="url(#ink-falloff)"
        strokeWidth={1}
        opacity={0.35}
      />
      {ticks.map((y) => (
        <g key={y} stroke="url(#ink-falloff)" strokeWidth={2}>
          <line x1={-TICK_PX} y1={y} x2={0} y2={y} />
          <line x1={width} y1={y} x2={width + TICK_PX} y2={y} />
        </g>
      ))}
      <g filter="url(#ink)" stroke="url(#ink-falloff)" strokeLinecap="round">
        {levels.slice(1).map((level, i) => (
          <line
            key={i}
            x1={xAt(i)}
            y1={yAt(i)}
            x2={xAt(i + 1)}
            y2={yAt(i + 1)}
            strokeWidth={STROKE_PX.quiet + (STROKE_PX.loud - STROKE_PX.quiet) * Math.abs(level)}
          />
        ))}
      </g>
    </svg>
  );
};
