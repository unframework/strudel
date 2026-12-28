import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { PromiseNotifier } from '../promiseNotifier.ts';
import { bootedFakeDeck } from '../session/fakeSession.ts';
import { SessionDeck } from '../session/sessionDeck.ts';
import { SessionDeckProvider } from '../session/SessionDeckProvider.tsx';
import { createPatternLoad } from '../patterns/loadPattern.ts';
import { PatternStore } from '../patterns/patternStore.ts';
import { seedPatterns } from '../patterns/seed.ts';
import { Stage } from '../stage/stage.ts';
import { TransportControls } from './TransportControls.tsx';

function TransportControlsWith({ boot }: { boot: () => PromiseNotifier<SessionDeck> }) {
  const [sessionDeck] = useState(boot);
  const [stage] = useState(() => {
    const store = new PatternStore(seedPatterns);
    return new Stage(
      store,
      createPatternLoad(store, () => 0),
      seedPatterns[0].id,
    );
  });
  return (
    <SessionDeckProvider sessionDeck={sessionDeck}>
      <TransportControls stage={stage} />
    </SessionDeckProvider>
  );
}

const meta = {
  title: 'TransportControls',
} satisfies Meta;

export default meta;

export const Booting: StoryObj = {
  render: () => <TransportControlsWith boot={() => new PromiseNotifier<SessionDeck>(new Promise(() => {}))} />,
};

export const Stopped: StoryObj = {
  render: () => <TransportControlsWith boot={() => bootedFakeDeck()} />,
};

export const Starting: StoryObj = {
  render: () => (
    <TransportControlsWith boot={() => bootedFakeDeck({ code: 's("bd")', evaluating: new Promise(() => {}) })} />
  ),
};

export const Playing: StoryObj = {
  render: () => <TransportControlsWith boot={() => bootedFakeDeck({ code: 's("bd")' })} />,
};

export const FailedToStart: StoryObj = {
  render: () => <TransportControlsWith boot={() => bootedFakeDeck({ code: 'broken' })} />,
};
