import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { PromiseNotifier } from '../promiseNotifier.ts';
import { fakeSession } from '../session/fakeSession.ts';
import { SessionDeck } from '../session/sessionDeck.ts';
import { SessionDeckProvider } from '../session/SessionDeckProvider.tsx';
import { TransportControls } from './TransportControls.tsx';

function bootedDeck({ code, evaluating }: { code?: string; evaluating?: Promise<void> } = {}) {
  const deck = new SessionDeck(() => fakeSession({ evaluating }).session);
  if (code !== undefined) void deck.go(code);
  return new PromiseNotifier(Promise.resolve(deck));
}

function TransportControlsWith({ boot }: { boot: () => PromiseNotifier<SessionDeck> }) {
  const [sessionDeck] = useState(boot);
  return (
    <SessionDeckProvider sessionDeck={sessionDeck}>
      <TransportControls getCode={() => 's("bd")'} />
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
  render: () => <TransportControlsWith boot={() => bootedDeck()} />,
};

export const Starting: StoryObj = {
  render: () => (
    <TransportControlsWith boot={() => bootedDeck({ code: 's("bd")', evaluating: new Promise(() => {}) })} />
  ),
};

export const Playing: StoryObj = {
  render: () => <TransportControlsWith boot={() => bootedDeck({ code: 's("bd")' })} />,
};

export const FailedToStart: StoryObj = {
  render: () => <TransportControlsWith boot={() => bootedDeck({ code: 'broken' })} />,
};
