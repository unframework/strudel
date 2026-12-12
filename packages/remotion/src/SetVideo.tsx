import { AbsoluteFill, Audio, Img, staticFile } from 'remotion';
import { SpectrumBars } from './SpectrumBars';

const PHOTO_GRADE = 'saturate(0.15) brightness(0.85) contrast(1.6)';
const TINT = { color: '#1c3f8f', opacity: 0.55 };

export const SetVideo = () => (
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
      <SpectrumBars height={300} />
    </AbsoluteFill>
    <Audio src={staticFile('audio.wav')} />
  </AbsoluteFill>
);
