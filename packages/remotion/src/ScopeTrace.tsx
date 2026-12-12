import { useCurrentFrame } from 'remotion';
import { traceAt, useScope } from './scope';

/** Triggered oscilloscope line of the frame's raw waveform, soft-clipped so loud hits stay inside the band. */
export const ScopeTrace = ({ height }: { height: number }) => {
  const scope = useScope();
  const frame = useCurrentFrame();
  if (!scope) return null;

  const trace = traceAt(scope, frame);
  const points = Array.from(trace, (point, x) => `${x},${0.5 - Math.tanh(point / scope.typicalPeak) * 0.48}`).join(' ');
  return (
    <svg
      width="100%"
      height={height}
      viewBox={`0 0 ${scope.pointCount - 1} 1`}
      preserveAspectRatio="none"
      style={{ filter: 'drop-shadow(0 0 6px #7fe3ff) drop-shadow(0 0 18px rgba(43, 127, 255, 0.8))' }}
    >
      <defs>
        <linearGradient id="trace" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2b7fff" stopOpacity="0" />
          <stop offset="0.15" stopColor="#7fe3ff" />
          <stop offset="0.5" stopColor="#ffffff" />
          <stop offset="0.85" stopColor="#7fe3ff" />
          <stop offset="1" stopColor="#2b7fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polyline
        points={points}
        fill="none"
        stroke="url(#trace)"
        strokeWidth={4}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
};
