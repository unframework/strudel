import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { createPatternLoad, randomLoadLatency } from './patterns/loadPattern.ts';
import { PatternStore } from './patterns/patternStore.ts';
import { seedPatterns } from './patterns/seed.ts';
import { PromiseNotifier } from './promiseNotifier.ts';
import { loadRuntime } from './session/runtime.ts';
import { Session } from './session/session.ts';
import { SessionDeck } from './session/sessionDeck.ts';
import { SessionDeckProvider } from './session/SessionDeckProvider.tsx';
import { Stage } from './stage/stage.ts';
import { getWebaudioClock } from './session/webaudioClock.ts';
import { loadWebaudioOutput } from './session/webaudioOutput.ts';
import { Studio } from './Studio.tsx';
import { InternalTransport } from './transport/internalTransport.ts';

let liveDeck: PromiseNotifier<SessionDeck> | undefined;
const bootingDeck = new PromiseNotifier<SessionDeck>(new Promise(() => {}));
const failedDeck = new PromiseNotifier<SessionDeck>(Promise.reject(new Error('could not load sample map')));

function StudioWith({ sessionDeck }: { sessionDeck: PromiseNotifier<SessionDeck> }) {
  const [store] = useState(() => new PatternStore(seedPatterns));
  const [stage] = useState(() => new Stage(store, createPatternLoad(store, randomLoadLatency), seedPatterns[0].id));
  return (
    <SessionDeckProvider sessionDeck={sessionDeck}>
      <Studio store={store} stage={stage} />
    </SessionDeckProvider>
  );
}

const meta = {
  title: 'Studio',
  decorators: [(Story) => <div className="h-screen">{Story()}</div>],
} satisfies Meta;

export default meta;

export const Live: StoryObj = {
  render: () => {
    liveDeck ??= new PromiseNotifier(
      Promise.all([loadRuntime(), loadWebaudioOutput()]).then(
        ([runtime, output]) =>
          new SessionDeck(() => new Session(runtime, new InternalTransport(getWebaudioClock()), output)),
      ),
    );
    return <StudioWith sessionDeck={liveDeck} />;
  },
};

export const Booting: StoryObj = {
  render: () => <StudioWith sessionDeck={bootingDeck} />,
};

export const BootFailed: StoryObj = {
  render: () => <StudioWith sessionDeck={failedDeck} />,
};
