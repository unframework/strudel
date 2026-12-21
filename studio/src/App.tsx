import { CodeEditor } from './editor/CodeEditor.tsx';

const initialCode = `$: s("bd [~ bd] sd [bd ~]")
$: note("<c3 eb3 g3 bb3>*2").s('sawtooth').lpf(800)
`;

export function App() {
  return (
    <div className="flex h-full flex-col bg-base-100 text-base-content">
      <header className="flex items-center gap-2 border-b border-base-300 px-3 py-1.5 text-sm">
        <span className="font-semibold tracking-wide">studio</span>
      </header>
      <main className="min-h-0 flex-1">
        <CodeEditor initialCode={initialCode} onChange={() => {}} />
      </main>
    </div>
  );
}
