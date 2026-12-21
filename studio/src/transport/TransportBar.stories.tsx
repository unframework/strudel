import type { Meta, StoryObj } from '@storybook/react-vite';
import { TransportBar, TransportReadout } from './TransportBar.tsx';

const meta = {
  component: TransportBar,
  args: {
    live: false,
    pending: false,
    onGo: () => {},
    onStop: () => {},
  },
} satisfies Meta<typeof TransportBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Stopped: Story = {};

export const Starting: Story = {
  args: { live: true, pending: true, children: <TransportReadout cps={0.5} getCycle={() => 0} /> },
};

export const Playing: Story = {
  args: { live: true, children: <TransportReadout cps={0.5} getCycle={() => 12.25} /> },
};
