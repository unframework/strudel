import type { Meta, StoryObj } from '@storybook/react-vite';
import { TransportBar } from './TransportBar.tsx';

const meta = {
  component: TransportBar,
  args: {
    snapshot: { transportRunning: false, outputOn: false, pending: false, error: null },
    onGo: () => {},
    onStop: () => {},
  },
} satisfies Meta<typeof TransportBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};

export const Evaluating: Story = {
  args: { snapshot: { transportRunning: false, outputOn: false, pending: true, error: null } },
};

export const Playing: Story = {
  args: { snapshot: { transportRunning: true, outputOn: true, pending: false, error: null } },
};

export const PlayingWithError: Story = {
  args: { snapshot: { transportRunning: true, outputOn: true, pending: false, error: 'Unexpected token' } },
};
