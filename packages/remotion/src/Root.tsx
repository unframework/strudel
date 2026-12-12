import { Composition } from 'remotion';
import { SetVideo, setVideoSchema } from './SetVideo';
import { fetchSpectrumMeta } from './spectrum';

export const Root = () => (
  <Composition
    id="Set"
    component={SetVideo}
    schema={setVideoSchema}
    defaultProps={{ visualizer: 'spectrum' as const }}
    width={2560}
    height={1440}
    fps={30}
    durationInFrames={1}
    calculateMetadata={async () => {
      const { fps, frameCount } = await fetchSpectrumMeta();
      return { fps, durationInFrames: frameCount };
    }}
  />
);
