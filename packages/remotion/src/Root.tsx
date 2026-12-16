import { Composition } from 'remotion';
import { PosterVideo, posterVideoSchema } from './poster/PosterVideo';
import { SetVideo, setVideoSchema } from './SetVideo';
import { fetchSpectrumMeta } from './spectrum';

const fromSpectrumLength = async () => {
  const { fps, frameCount } = await fetchSpectrumMeta();
  return { fps, durationInFrames: frameCount };
};

export const Root = () => (
  <>
    <Composition
      id="Set"
      component={SetVideo}
      schema={setVideoSchema}
      defaultProps={{ visualizer: 'spectrum' as const }}
      width={2560}
      height={1440}
      fps={30}
      durationInFrames={1}
      calculateMetadata={fromSpectrumLength}
    />
    <Composition
      id="SetPoster"
      component={PosterVideo}
      schema={posterVideoSchema}
      defaultProps={{
        tagLeft: 'CAPTURE 001',
        tagRight: 'STRUDEL OSC SUPERCOLLIDER',
        scopeLeft: 'CH.1',
        scopeRight: 'MONO SUM',
        artist: 'LINE.CTRL',
        title: 'SET 001 @ HEX HOUSE 2026-12-05',
        recId: 'REC ID',
      }}
      width={2560}
      height={1440}
      fps={30}
      durationInFrames={1}
      calculateMetadata={fromSpectrumLength}
    />
  </>
);
