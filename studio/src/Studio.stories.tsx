import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { createMockPatternStore, randomLatency } from './patterns/patternStore.ts';
import { PatternStoreProvider } from './patterns/PatternStoreProvider.tsx';
import { staticSync } from './patterns/fakeSync.ts';
import { PatternSyncProvider } from './patterns/PatternSyncProvider.tsx';
import { seedPatterns } from './patterns/seed.ts';
import { failedBoot } from './session/fakeSession.ts';
import { loadRuntime } from './session/runtime.ts';
import { Session } from './session/session.ts';
import { SessionDeck } from './session/sessionDeck.ts';
import { SessionDeckProvider } from './session/SessionDeckProvider.tsx';
import { getWebaudioClock } from './session/webaudioClock.ts';
import { loadWebaudioOutput } from './session/webaudioOutput.ts';
import { Studio } from './Studio.tsx';
import { InternalTransport } from './transport/internalTransport.ts';

let liveBoot: Promise<SessionDeck> | undefined;
const pendingBoot = new Promise<SessionDeck>(() => {});
const rejectedBoot = failedBoot('could not load sample map');
const syncedSync = staticSync({ unsyncedCount: 0, lastSyncedAt: Date.now() });

function StudioWith({ boot }: { boot: Promise<SessionDeck> }) {
  const [store] = useState(() => createMockPatternStore(seedPatterns, randomLatency));
  return (
    <PatternStoreProvider store={store}>
      <PatternSyncProvider sync={syncedSync}>
        <SessionDeckProvider boot={boot}>
          <Studio />
        </SessionDeckProvider>
      </PatternSyncProvider>
    </PatternStoreProvider>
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
        new SessionDeck(
          output,
          (output) => new Session(runtime, new InternalTransport(getWebaudioClock()), output),
          runtime.prepare,
        ),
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
