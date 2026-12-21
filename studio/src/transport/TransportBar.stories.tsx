import type { Meta, StoryObj } from '@storybook/react-vite';
import { TransportBar } from './TransportBar.tsx';

const meta = {
  component: TransportBar,
  args: {
    session: { outputOn: false, pending: false, error: null },
    transport: { running: false, cps: 0.5 },
    getCycle: () => 0,
    onGo: () => {},
    onStop: () => {},
    onRestart: () => {},
  },
} satisfies Meta<typeof TransportBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};

export const Evaluating: Story = {
  args: { session: { outputOn: false, pending: true, error: null } },
};

export const Playing: Story = {
  args: {
    session: { outputOn: true, pending: false, error: null },
    transport: { running: true, cps: 0.5 },
    getCycle: () => 12.25,
  },
};

export const StoppedWhileTransportRuns: Story = {
  args: {
    session: { outputOn: false, pending: false, error: null },
    transport: { running: true, cps: 0.5 },
    getCycle: () => 12.25,
  },
};
