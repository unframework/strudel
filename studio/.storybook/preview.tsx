import type { Preview } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import '../src/index.css';

document.documentElement.dataset.theme = 'mono';

const preview: Preview = {
  parameters: {
    layout: 'fullscreen',
    backgrounds: { disable: true },
  },
  decorators: [(Story) => <MemoryRouter>{Story()}</MemoryRouter>],
};

export default preview;
