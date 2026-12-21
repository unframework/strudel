import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { PatternStore } from './patterns/patternStore.ts';
import { seedPatterns } from './patterns/seed.ts';
import { PromiseNotifier } from './promiseNotifier.ts';
import { loadRuntime } from './session/runtime.ts';
import { Session } from './session/session.ts';
import { Stage } from './stage/stage.ts';
import { getWebaudioClock } from './session/webaudioClock.ts';
import { loadWebaudioOutput } from './session/webaudioOutput.ts';
import { Studio } from './Studio.tsx';
import { InternalTransport } from './transport/internalTransport.ts';

let liveSession: PromiseNotifier<() => Session> | undefined;
const bootingSession = new PromiseNotifier<() => Session>(new Promise(() => {}));
const failedSession = new PromiseNotifier<() => Session>(Promise.reject(new Error('could not load sample map')));

function StudioWith({ createSession }: { createSession: PromiseNotifier<() => Session> }) {
  const [store] = useState(() => new PatternStore(seedPatterns));
  const [stage] = useState(() => new Stage(store, seedPatterns[0].id));
  return <Studio createSession={createSession} store={store} stage={stage} />;
}

const meta = {
  title: 'Studio',
  decorators: [(Story) => <div className="h-screen">{Story()}</div>],
} satisfies Meta;

export default meta;

export const Live: StoryObj = {
  render: () => {
    liveSession ??= new PromiseNotifier(
      Promise.all([loadRuntime(), loadWebaudioOutput()]).then(
        ([runtime, output]) =>
          () =>
            new Session(runtime, new InternalTransport(getWebaudioClock()), output),
      ),
    );
    return <StudioWith createSession={liveSession} />;
  },
};

export const Booting: StoryObj = {
  render: () => <StudioWith createSession={bootingSession} />,
};

export const BootFailed: StoryObj = {
  render: () => <StudioWith createSession={failedSession} />,
};
