import { AbsoluteFill, Audio, Img, staticFile } from 'remotion';
import { z } from 'zod';
import { ScopeTrace } from './ScopeTrace';
import { SpectrumBars } from './SpectrumBars';
import { WaveformScroll } from './WaveformScroll';

const PHOTO_GRADE = 'saturate(0.15) brightness(0.85) contrast(1.6)';
const TINT = { color: '#1c3f8f', opacity: 0.55 };

export const setVideoSchema = z.object({ visualizer: z.enum(['spectrum', 'waveform', 'scope']) });

export const SetVideo = ({ visualizer }: z.infer<typeof setVideoSchema>) => (
  <AbsoluteFill style={{ backgroundColor: 'black' }}>
    <Img
      src={staticFile('photo.jpg')}
      style={{
        width: '100%',
        filter: PHOTO_GRADE,
        maskImage: 'linear-gradient(to bottom, black 65%, transparent 100%)',
      }}
    />
    <AbsoluteFill style={{ backgroundColor: TINT.color, opacity: TINT.opacity, mixBlendMode: 'color' }} />
    <AbsoluteFill style={{ justifyContent: 'flex-end', padding: '0 160px 60px' }}>
      {visualizer === 'waveform' ? (
        <WaveformScroll height={300} />
      ) : visualizer === 'scope' ? (
        <ScopeTrace height={300} />
      ) : (
        <SpectrumBars height={300} />
      )}
    </AbsoluteFill>
    <Audio src={staticFile('audio.wav')} />
  </AbsoluteFill>
);
