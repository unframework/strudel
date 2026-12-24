import clsx from 'clsx';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { CodeEditor } from './editor/CodeEditor.tsx';
import type { Focusable } from './editor/focusable.ts';
import { Finder } from './finder/Finder.tsx';
import type { PatternStore } from './patterns/patternStore.ts';
import { useSessionDeckBoot, useSessionSnapshot } from './session/SessionDeckProvider.tsx';
import type { Stage } from './stage/stage.ts';
import { TransportControls } from './transport/TransportControls.tsx';
import { useKeymap } from './useKeymap.ts';
import { useSnapshot } from './useSnapshot.ts';

const barButtonClass = 'btn btn-xs btn-ghost px-1 font-display text-xl font-normal uppercase md:hidden';

function ErrorLine({ message }: { message: string }) {
  return (
    <div className="border-t border-base-300 bg-base-200 px-2 py-1 whitespace-pre-wrap text-error">
      error: {message}
    </div>
  );
}

export function Studio({ store, stage }: { store: PatternStore; stage: Stage }) {
  const boot = useSessionDeckBoot();
  const { live, error } = useSessionSnapshot();
  const patterns = useSnapshot(store);
  const pattern = useSnapshot(stage);
  const [paneOpen, setPaneOpen] = useState(false);
  const stageRef = useRef<Focusable>(null);
  const finderRef = useRef<Focusable>(null);

  const focusStage = () => {
    setPaneOpen(false);
    stageRef.current!.focus();
  };

  const focusFinder = () => {
    flushSync(() => setPaneOpen(true));
    finderRef.current!.focus();
  };

  useKeymap({
    'Mod-p': focusFinder,
  });

  return (
    <div className="flex h-full flex-col bg-base-100 text-base-content">
      <header className="flex items-center gap-4 border-b border-base-300 bg-base-200 px-2 py-1">
        <span className="font-display text-2xl leading-none">studio</span>
        <TransportControls getCode={stage.getCode} />
        <button className={clsx(barButtonClass, 'ml-auto')} onClick={focusFinder}>
          [find]
        </button>
      </header>
      <div className="relative flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1">
            <CodeEditor key={pattern.id} ref={stageRef} initialCode={pattern.code} onChange={stage.edit} />
          </div>
          {error !== null && <ErrorLine message={error} />}
          {boot.status === 'rejected' && <ErrorLine message={boot.error} />}
          <footer className="truncate border-t border-base-300 bg-base-200 px-2 text-xs text-secondary">
            {pattern.name}
          </footer>
        </main>
        <aside
          className={clsx(
            'flex flex-col bg-base-100 max-md:absolute max-md:inset-0 max-md:z-10 md:w-2/5 md:border-l md:border-base-300',
            !paneOpen && 'max-md:hidden',
          )}
          onKeyDown={(event) => event.key === 'Escape' && focusStage()}
        >
          <nav className="flex items-center border-b border-base-300 bg-base-200 px-2 py-1">
            <span className="font-display text-xl leading-none uppercase">[find]</span>
            <button className={clsx(barButtonClass, 'ml-auto')} onClick={focusStage}>
              [close]
            </button>
          </nav>
          <div className="min-h-0 flex-1">
            <Finder
              ref={finderRef}
              patterns={patterns}
              stageId={pattern.id}
              locked={live}
              onOpen={(id) => {
                stage.open(id);
                focusStage();
              }}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
