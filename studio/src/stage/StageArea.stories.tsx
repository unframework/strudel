import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useState } from 'react';
import { createMockPatternStore, type PatternStore } from '../patterns/patternStore.ts';
import { PatternStoreProvider } from '../patterns/PatternStoreProvider.tsx';
import { seedPatterns } from '../patterns/seed.ts';
import { bootedFakeDeck, failedBoot } from '../session/fakeSession.ts';
import type { SessionDeck } from '../session/sessionDeck.ts';
import { SessionDeckProvider } from '../session/SessionDeckProvider.tsx';
import { StageArea } from './StageArea.tsx';
import { StatusFooter } from './StatusFooter.tsx';
import { useStage } from './useStage.ts';

type Get = PatternStore['get'];
const stalledGet: Get = () => new Promise(() => {});
const failingGet: Get = () => Promise.reject(new Error('pattern server offline'));

/** Once the first pattern is on stage, moves on to the next one when `next` is set. */
function StagedArea({ empty, next }: { empty: boolean; next: boolean }) {
  const [id, setId] = useState(empty ? undefined : seedPatterns[0].id);
  const stage = useStage(id);

  useEffect(() => {
    if (next && stage.pattern !== undefined) setId(seedPatterns[1].id);
  }, [next, stage.pattern]);

  return (
    <div className="flex h-screen flex-col">
      <StageArea className="min-h-0 flex-1" stage={stage} />
      <StatusFooter stage={stage} />
    </div>
  );
}

function StageAreaWith({
  boot,
  nextGet,
  empty = false,
}: {
  boot: () => Promise<SessionDeck>;
  /** Answers loads of the next pattern. */
  nextGet?: Get;
  empty?: boolean;
}) {
  const [sessionDeckBoot] = useState(boot);
  const [store] = useState((): PatternStore => {
    const instant = createMockPatternStore(seedPatterns, () => 0);
    if (nextGet === undefined) return instant;
    return { ...instant, get: (id) => (id === seedPatterns[1].id ? nextGet(id) : instant.get(id)) };
  });

  return (
    <PatternStoreProvider store={store}>
      <SessionDeckProvider boot={sessionDeckBoot}>
        <StagedArea empty={empty} next={nextGet !== undefined} />
      </SessionDeckProvider>
    </PatternStoreProvider>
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
  render: () => (
    <StageAreaWith boot={() => bootedFakeDeck({ code: 'broken', meta: { patternId: seedPatterns[0].id } })} />
  ),
};

export const PlayingAnother: StoryObj = {
  render: () => (
    <StageAreaWith boot={() => bootedFakeDeck({ code: 's("bd")', meta: { patternId: seedPatterns[1].id } })} />
  ),
};

export const BootFailed: StoryObj = {
  render: () => <StageAreaWith boot={() => failedBoot('could not load sample map')} />,
};

export const LoadPending: StoryObj = {
  render: () => <StageAreaWith boot={() => bootedFakeDeck()} nextGet={stalledGet} />,
};

export const LoadFailed: StoryObj = {
  render: () => <StageAreaWith boot={() => bootedFakeDeck()} nextGet={failingGet} />,
};
