import type { Meta, StoryObj } from '@storybook/react-vite';
import { useLayoutEffect } from 'react';
import { CodeEditor } from './CodeEditor.tsx';
import { loadDoc, rewrite, setPlaying, setReadOnly, useEditorView } from './editorView.ts';
import { parseSlider } from './sliderSiteWidget.tsx';

interface EditorProps {
  code: string;
  readOnly?: boolean;
  isPlaying?: boolean;
}

function sliderSites(code: string) {
  return [...code.matchAll(/slider\([^)]*\)/g)].map(({ 0: text, index: from }) => {
    const { value, min, max, step } = parseSlider(text) ?? { value: 0.6, min: 0, max: 1 };
    let current = value;
    const mount = { type: 'slider', min, max, step, get: () => current, set: (next: number) => (current = next) };
    return { from, to: from + text.length, mounts: [mount] };
  });
}

function Editor({ code, readOnly = false, isPlaying = false }: EditorProps) {
  const view = useEditorView(() => {});
  useLayoutEffect(() => {
    if (view === null) return;
    loadDoc(view, code);
    setReadOnly(view, readOnly);
    const source = rewrite(view, () => []);
    const feed = { ...source, version: 1, locations: [], sites: sliderSites(code), queryHaps: () => [] };
    setPlaying(view, isPlaying ? feed : null);
  }, [view, code, readOnly, isPlaying]);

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

export const Sliders: Story = {
  args: {
    isPlaying: true,
    code: `$: s("bd*4").gain(slider(0.532)).pan(slider(0.25, -1, 1))
$: note("c3").lpf(slider(800, 20, 20000)).room(slider(0.3 * 2))
$: note("c3").transpose(slider(3, -12, 12, 1))
`,
  },
};
