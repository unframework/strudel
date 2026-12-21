import type { Preview } from '@storybook/react-vite';
import '../src/index.css';

document.documentElement.dataset.theme = 'mono';

const preview: Preview = {
  parameters: {
    layout: 'fullscreen',
    backgrounds: { disable: true },
  },
};

export default preview;
