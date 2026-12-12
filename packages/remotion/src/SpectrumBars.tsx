import { useCurrentFrame } from 'remotion';
import { levelsAt, useSpectrum } from './spectrum';

const BAR_FILL = 0.7;

export const SpectrumBars = ({ height }: { height: number }) => {
  const spectrum = useSpectrum();
  const frame = useCurrentFrame();
  if (!spectrum) return null;

  const levels = levelsAt(spectrum, frame);
  return (
    <svg
      width="100%"
      height={height}
      viewBox={`0 0 ${spectrum.bandCount} 1`}
      preserveAspectRatio="none"
      style={{ filter: 'drop-shadow(0 0 12px rgba(120, 220, 255, 0.6))' }}
    >
      <defs>
        <linearGradient id="bar" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#2b7fff" />
          <stop offset="0.6" stopColor="#7fe3ff" />
          <stop offset="1" stopColor="#ffffff" />
        </linearGradient>
      </defs>
      {Array.from(levels, (level, band) => {
        const barHeight = (level / 255) ** 1.6;
        return (
          <rect
            key={band}
            x={band + (1 - BAR_FILL) / 2}
            y={1 - barHeight}
            width={BAR_FILL}
            height={barHeight}
            fill="url(#bar)"
          />
        );
      })}
    </svg>
  );
};
