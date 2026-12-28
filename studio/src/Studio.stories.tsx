import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { createPatternLoad, randomLoadLatency } from './patterns/loadPattern.ts';
import { PatternStore } from './patterns/patternStore.ts';
import { seedPatterns } from './patterns/seed.ts';
import { failedBoot } from './session/fakeSession.ts';
import { loadRuntime } from './session/runtime.ts';
import { Session } from './session/session.ts';
import { SessionDeck } from './session/sessionDeck.ts';
import { SessionDeckProvider } from './session/SessionDeckProvider.tsx';
import { Stage } from './stage/stage.ts';
import { getWebaudioClock } from './session/webaudioClock.ts';
import { loadWebaudioOutput } from './session/webaudioOutput.ts';
import { Studio } from './Studio.tsx';
import { InternalTransport } from './transport/internalTransport.ts';

let liveBoot: Promise<SessionDeck> | undefined;
const pendingBoot = new Promise<SessionDeck>(() => {});
const rejectedBoot = failedBoot('could not load sample map');

function StudioWith({ boot }: { boot: Promise<SessionDeck> }) {
  const [store] = useState(() => new PatternStore(seedPatterns));
  const [stage] = useState(() => new Stage(store, createPatternLoad(store, randomLoadLatency), seedPatterns[0].id));
  return (
    <SessionDeckProvider boot={boot}>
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
    liveBoot ??= Promise.all([loadRuntime(), loadWebaudioOutput()]).then(
      ([runtime, output]) =>
        new SessionDeck(() => new Session(runtime, new InternalTransport(getWebaudioClock()), output)),
    );
    return <StudioWith boot={liveBoot} />;
  },
};

export const Booting: StoryObj = {
  render: () => <StudioWith boot={pendingBoot} />,
};

export const BootFailed: StoryObj = {
  render: () => <StudioWith boot={rejectedBoot} />,
};
