import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useState } from 'react';
import { createPatternLoad, type LoadPattern } from '../patterns/loadPattern.ts';
import { PatternStore } from '../patterns/patternStore.ts';
import { seedPatterns } from '../patterns/seed.ts';
import { bootedFakeDeck, failedBoot } from '../session/fakeSession.ts';
import type { SessionDeck } from '../session/sessionDeck.ts';
import { SessionDeckProvider } from '../session/SessionDeckProvider.tsx';
import { StageArea } from './StageArea.tsx';
import { StatusFooter } from './StatusFooter.tsx';
import { useStage } from './useStage.ts';

const stalledLoad: LoadPattern = () => new Promise(() => {});
const failingLoad: LoadPattern = () => Promise.reject(new Error('pattern server offline'));

function StageAreaWith({
  boot,
  nextLoad,
  empty = false,
}: {
  boot: () => Promise<SessionDeck>;
  /** Once the first pattern is on stage, moves on to the next one through this load. */
  nextLoad?: LoadPattern;
  empty?: boolean;
}) {
  const [sessionDeckBoot] = useState(boot);
  const [store] = useState(() => new PatternStore(seedPatterns));
  const [instantLoad] = useState(() => createPatternLoad(store, () => 0));
  const [id, setId] = useState(empty ? undefined : seedPatterns[0].id);
  const stage = useStage(store, nextLoad !== undefined && id === seedPatterns[1].id ? nextLoad : instantLoad, id);

  useEffect(() => {
    if (nextLoad !== undefined && stage.pattern !== undefined) setId(seedPatterns[1].id);
  }, [nextLoad, stage.pattern]);

  return (
    <SessionDeckProvider boot={sessionDeckBoot}>
      <div className="flex h-screen flex-col">
        <StageArea className="min-h-0 flex-1" stage={stage} store={store} />
        <StatusFooter stage={stage} store={store} />
      </div>
    </SessionDeckProvider>
  );
}

const meta = {
  title: 'StageArea',
} satisfies Meta;

export default meta;

export const Idle: StoryObj = {
  render: () => <StageAreaWith boot={() => bootedFakeDeck()} />,
};

export const NoPattern: StoryObj = {
  render: () => <StageAreaWith boot={() => bootedFakeDeck()} empty />,
};

export const EvalError: StoryObj = {
  render: () => <StageAreaWith boot={() => bootedFakeDeck({ code: 'broken', source: seedPatterns[0].id })} />,
};

export const PlayingAnother: StoryObj = {
  render: () => <StageAreaWith boot={() => bootedFakeDeck({ code: 's("bd")', source: seedPatterns[1].id })} />,
};

export const BootFailed: StoryObj = {
  render: () => <StageAreaWith boot={() => failedBoot('could not load sample map')} />,
};

export const LoadPending: StoryObj = {
  render: () => <StageAreaWith boot={() => bootedFakeDeck()} nextLoad={stalledLoad} />,
};

export const LoadFailed: StoryObj = {
  render: () => <StageAreaWith boot={() => bootedFakeDeck()} nextLoad={failingLoad} />,
};
