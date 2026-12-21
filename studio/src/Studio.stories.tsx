import type { Meta, StoryObj } from '@storybook/react-vite';
import { initialCode } from './initialCode.ts';
import { Session } from './session/session.ts';
import { createWebaudioEngine } from './session/webaudioEngine.ts';
import { Studio } from './Studio.tsx';

let liveSession: Session | undefined;

const meta = {
  title: 'Studio',
  decorators: [(Story) => <div className="h-screen">{Story()}</div>],
} satisfies Meta;

export default meta;

export const Live: StoryObj = {
  render: () => {
    liveSession ??= new Session(createWebaudioEngine());
    return <Studio session={liveSession} initialCode={initialCode} />;
  },
};
