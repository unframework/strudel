import type { Meta, StoryObj } from '@storybook/react-vite';
import { App } from './App.tsx';

const meta = {
  component: App,
  decorators: [(Story) => <div className="h-screen">{Story()}</div>],
} satisfies Meta<typeof App>;

export default meta;

export const Default: StoryObj<typeof meta> = {};
