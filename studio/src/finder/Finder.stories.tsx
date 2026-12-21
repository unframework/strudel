import type { Meta, StoryObj } from '@storybook/react-vite';
import { seedPatterns } from '../patterns/seed.ts';
import { Finder } from './Finder.tsx';

const meta = {
  component: Finder,
  args: {
    patterns: seedPatterns,
    stageId: seedPatterns[0].id,
    locked: false,
    onOpen: () => {},
  },
  decorators: [(Story) => <div className="h-screen w-2/5 border-r border-base-300">{Story()}</div>],
} satisfies Meta<typeof Finder>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Stopped: Story = {};

export const Playing: Story = { args: { locked: true } };

export const Empty: Story = { args: { patterns: [] } };
