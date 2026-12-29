import type { Meta, StoryObj } from '@storybook/react-vite';
import { CodeEditor } from './CodeEditor.tsx';

const meta = {
  component: CodeEditor,
  args: { onChange: () => {} },
  decorators: [(Story) => <div className="h-screen">{Story()}</div>],
} satisfies Meta<typeof CodeEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { args: { docKey: 'empty', initialCode: '' } };

export const Pattern: Story = {
  args: {
    docKey: 'pattern',
    initialCode: `// a drum loop
setcpm(120 / 4)

$: s("bd [~ bd] sd [bd ~]").bank('RolandTR909')
$: note("<c3 eb3 g3 bb3>*2").s('sawtooth').lpf(sine.range(400, 2000).slow(4))
`,
  },
};

export const ReadOnly: Story = { args: { ...Pattern.args, readOnly: true } };
