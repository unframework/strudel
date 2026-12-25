import { useRef } from 'react';
import type { Focusable } from './editor/focusable.ts';
import { Finder } from './finder/Finder.tsx';
import { paneButtonClass, SidePane, usePane } from './pane/SidePane.tsx';
import type { PatternStore } from './patterns/patternStore.ts';
import type { Stage } from './stage/stage.ts';
import { StageArea } from './stage/StageArea.tsx';
import { TransportControls } from './transport/TransportControls.tsx';
import { useKeymap } from './useKeymap.ts';
import { useSnapshot } from './useSnapshot.ts';

export function Studio({ store, stage }: { store: PatternStore; stage: Stage }) {
  const patterns = useSnapshot(store);
  const pattern = useSnapshot(stage);
  const pane = usePane();
  const headerRef = useRef<HTMLElement>(null);
  const stageRef = useRef<Focusable>(null);
  const finderRef = useRef<Focusable>(null);

  const focusStage = () => stageRef.current!.focus();
  const focusFinder = () => (pane.visible ? finderRef.current!.focus() : pane.overlay.show());

  useKeymap({
    'Mod-p': focusFinder,
  });

  return (
    <div className="flex h-full flex-col bg-base-100 text-base-content">
      <header ref={headerRef} className="flex items-center gap-4 border-b border-base-300 bg-base-200 px-2 py-1">
        <span className="font-display text-2xl leading-none">studio</span>
        <TransportControls stage={stage} />
        <div className="ml-auto flex gap-2">
          <button className={paneButtonClass} onClick={focusFinder}>
            [find]
          </button>
          {!pane.wide && pane.overlay.isOpen && (
            <button className={paneButtonClass} onClick={() => void pane.overlay.close()}>
              [close]
            </button>
          )}
        </div>
      </header>
      <div className="relative flex min-h-0 flex-1">
        <StageArea ref={stageRef} stage={stage} store={store} />
        <SidePane
          pane={pane}
          title="find"
          viewRef={finderRef}
          getInsideElements={() => [headerRef.current!]}
          onExit={focusStage}
        >
          <Finder
            ref={finderRef}
            patterns={patterns}
            stageId={pattern.id}
            onLoad={async (id) => {
              await pane.overlay.close();
              stage.load(id);
              focusStage();
            }}
          />
        </SidePane>
      </div>
    </div>
  );
}
