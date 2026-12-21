import type { Meta, StoryObj } from '@storybook/react-vite';
import { initialCode } from './initialCode.ts';
import { PromiseNotifier } from './promiseNotifier.ts';
import { loadRuntime } from './session/runtime.ts';
import { Session } from './session/session.ts';
import { getWebaudioClock } from './session/webaudioClock.ts';
import { loadWebaudioOutput } from './session/webaudioOutput.ts';
import { Studio } from './Studio.tsx';
import { InternalTransport } from './transport/internalTransport.ts';

let liveSession: PromiseNotifier<() => Session> | undefined;
const bootingSession = new PromiseNotifier<() => Session>(new Promise(() => {}));
const failedSession = new PromiseNotifier<() => Session>(Promise.reject(new Error('could not load sample map')));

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
    return <Studio createSession={liveSession} initialCode={initialCode} />;
  },
};

export const Booting: StoryObj = {
  render: () => <Studio createSession={bootingSession} initialCode={initialCode} />,
};

export const BootFailed: StoryObj = {
  render: () => <Studio createSession={failedSession} initialCode={initialCode} />,
};
