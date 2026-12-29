import { useCurrentFrame, useVideoConfig } from 'remotion';
import { useWaveform, type Waveform } from './waveform';

const WINDOW_SECONDS = 6;

/** Mirrored outline of one envelope channel over [first, first + count) columns, in viewBox units. */
function envelopePath(waveform: Waveform, channel: 0 | 1, first: number, count: number) {
  const heightAt = (x: number) => {
    const column = first + x;
    if (column < 0 || column >= waveform.columnCount) return 0;
    return waveform.columns[column * 2 + channel] / waveform.loudestPeak / 2;
  };
  const top = Array.from({ length: count }, (_, x) => `${x + 0.5},${0.5 - heightAt(x)}`);
  const bottom = Array.from({ length: count }, (_, x) => `${count - x - 0.5},${0.5 + heightAt(count - x - 1)}`);
  return `M${top.join('L')}L${bottom.join('L')}Z`;
}

/** Scrolling amplitude envelope with the playhead in the middle: already-played audio lit, upcoming audio dim. */
export const WaveformScroll = ({ height }: { height: number }) => {
  const waveform = useWaveform();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!waveform) return null;

  const count = WINDOW_SECONDS * waveform.columnsPerSecond;
  const playhead = Math.round((frame / fps) * waveform.columnsPerSecond);
  const first = playhead - count / 2;
  const peak = envelopePath(waveform, 0, first, count);
  const rms = envelopePath(waveform, 1, first, count);

  return (
    <svg
      width="100%"
      height={height}
      viewBox={`0 0 ${count} 1`}
      preserveAspectRatio="none"
      style={{ filter: 'drop-shadow(0 0 12px rgba(120, 220, 255, 0.6))' }}
    >
      <defs>
        <linearGradient id="played" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2b7fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#7fe3ff" />
        </linearGradient>
        <clipPath id="past">
          <rect x={0} y={0} width={count / 2} height={1} />
        </clipPath>
        <clipPath id="future">
          <rect x={count / 2} y={0} width={count / 2} height={1} />
        </clipPath>
      </defs>
      <g clipPath="url(#future)" fill="#2b7fff">
        <path d={peak} opacity={0.2} />
        <path d={rms} opacity={0.45} />
      </g>
      <g clipPath="url(#past)" fill="url(#played)">
        <path d={peak} opacity={0.45} />
        <path d={rms} />
      </g>
      <rect x={count / 2 - 0.75} y={0} width={1.5} height={1} fill="#ffffff" />
    </svg>
  );
};
