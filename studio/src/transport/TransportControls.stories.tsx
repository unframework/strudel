import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { bootedFakeDeck, failedBoot } from '../session/fakeSession.ts';
import { SessionDeck } from '../session/sessionDeck.ts';
import { SessionDeckProvider, useDeck } from '../session/SessionDeckProvider.tsx';
import { TransportControls } from './TransportControls.tsx';

function DeckTransportControls() {
  const { isReady, play } = useDeck();
  return <TransportControls onGo={isReady ? () => void play('s("bd")', 'p1') : undefined} />;
}

function TransportControlsWith({ boot }: { boot: () => Promise<SessionDeck> }) {
  const [sessionDeckBoot] = useState(boot);
  return (
    <SessionDeckProvider boot={sessionDeckBoot}>
      <DeckTransportControls />
    </SessionDeckProvider>
  );
}

const meta = {
  title: 'TransportControls',
} satisfies Meta;

export default meta;

export const Booting: StoryObj = {
  render: () => <TransportControlsWith boot={() => new Promise<SessionDeck>(() => {})} />,
};

export const BootFailed: StoryObj = {
  render: () => <TransportControlsWith boot={() => failedBoot('could not load sample map')} />,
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
