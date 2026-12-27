import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { PatternStore } from '../patterns/patternStore.ts';
import { seedPatterns } from '../patterns/seed.ts';
import { PromiseNotifier } from '../promiseNotifier.ts';
import { bootedFakeDeck } from '../session/fakeSession.ts';
import type { SessionDeck } from '../session/sessionDeck.ts';
import { SessionDeckProvider } from '../session/SessionDeckProvider.tsx';
import { Stage } from './stage.ts';
import { StageArea } from './StageArea.tsx';

function StageAreaWith({ boot }: { boot: () => PromiseNotifier<SessionDeck> }) {
  const [sessionDeck] = useState(boot);
  const [store] = useState(() => new PatternStore(seedPatterns));
  const [stage] = useState(() => new Stage(store, seedPatterns[0].id));
  return (
    <SessionDeckProvider sessionDeck={sessionDeck}>
      <div className="flex h-screen">
        <StageArea className="min-w-0 flex-1" stage={stage} store={store} />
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

export const EvalError: StoryObj = {
  render: () => <StageAreaWith boot={() => bootedFakeDeck({ code: 'broken', source: seedPatterns[0].id })} />,
};

export const PlayingAnother: StoryObj = {
  render: () => <StageAreaWith boot={() => bootedFakeDeck({ code: 's("bd")', source: seedPatterns[1].id })} />,
};

export const BootFailed: StoryObj = {
  render: () => (
    <StageAreaWith
      boot={() => new PromiseNotifier<SessionDeck>(Promise.reject(new Error('could not load sample map')))}
    />
  ),
};
