import type { Meta, StoryObj } from '@storybook/react-vite';
import { useLayoutEffect } from 'react';
import { CodeEditor } from './CodeEditor.tsx';
import { loadDoc, setReadOnly, useEditorView } from './editorView.ts';

function Editor({ code, readOnly = false }: { code: string; readOnly?: boolean }) {
  const view = useEditorView(() => {});
  useLayoutEffect(() => {
    if (view === null) return;
    loadDoc(view, code);
    setReadOnly(view, readOnly);
  }, [view, code, readOnly]);

  return <CodeEditor view={view} />;
}

const meta = {
  component: Editor,
  decorators: [(Story) => <div className="h-screen">{Story()}</div>],
} satisfies Meta<typeof Editor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { args: { code: '' } };

export const Pattern: Story = {
  args: {
    code: `// a drum loop
setcpm(120 / 4)

$: s("bd [~ bd] sd [bd ~]").bank('RolandTR909')
$: note("<c3 eb3 g3 bb3>*2").s('sawtooth').lpf(sine.range(400, 2000).slow(4))
`,
  },
};

export const ReadOnly: Story = { args: { ...Pattern.args, readOnly: true } };
