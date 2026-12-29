import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { bootedFakeDeck } from '../session/fakeSession.ts';
import { SessionDeck } from '../session/sessionDeck.ts';
import { SessionDeckProvider } from '../session/SessionDeckProvider.tsx';
import { createMockPatternStore } from '../patterns/patternStore.ts';
import { PatternStoreProvider } from '../patterns/PatternStoreProvider.tsx';
import { seedPatterns } from '../patterns/seed.ts';
import { useStage } from '../stage/useStage.ts';
import { TransportControls } from './TransportControls.tsx';

function StagedTransportControls() {
  const stage = useStage(seedPatterns[0].id);
  return <TransportControls stage={stage} />;
}

function TransportControlsWith({ boot }: { boot: () => Promise<SessionDeck> }) {
  const [sessionDeckBoot] = useState(boot);
  const [store] = useState(() => createMockPatternStore(seedPatterns, () => 0));
  return (
    <PatternStoreProvider store={store}>
      <SessionDeckProvider boot={sessionDeckBoot}>
        <StagedTransportControls />
      </SessionDeckProvider>
    </PatternStoreProvider>
  );
}

const meta = {
  title: 'TransportControls',
} satisfies Meta;

export default meta;

export const Booting: StoryObj = {
  render: () => <TransportControlsWith boot={() => new Promise<SessionDeck>(() => {})} />,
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
