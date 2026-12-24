import clsx from 'clsx';
import { useRef } from 'react';
import type { Focusable } from './editor/focusable.ts';
import { Finder } from './finder/Finder.tsx';
import { useOverlayIntent } from './interaction/overlayIntent.ts';
import { paneButtonClass, SidePane } from './pane/SidePane.tsx';
import type { PatternStore } from './patterns/patternStore.ts';
import { useSessionSnapshot } from './session/SessionDeckProvider.tsx';
import type { Stage } from './stage/stage.ts';
import { StageArea } from './stage/StageArea.tsx';
import { TransportControls } from './transport/TransportControls.tsx';
import { useKeymap } from './useKeymap.ts';
import { useMediaQuery } from './useMediaQuery.ts';
import { useSnapshot } from './useSnapshot.ts';

const wideQuery = '(min-width: 48rem)';

export function Studio({ store, stage }: { store: PatternStore; stage: Stage }) {
  const { live } = useSessionSnapshot();
  const patterns = useSnapshot(store);
  const pattern = useSnapshot(stage);
  const wide = useMediaQuery(wideQuery);
  const pane = useOverlayIntent();
  const headerRef = useRef<HTMLElement>(null);
  const stageRef = useRef<Focusable>(null);
  const finderRef = useRef<Focusable>(null);

  const focusStage = () => stageRef.current!.focus();
  const focusFinder = () => (wide || pane.isOpen ? finderRef.current!.focus() : pane.show());

  useKeymap({
    'Mod-p': focusFinder,
  });

  return (
    <div className="flex h-full flex-col bg-base-100 text-base-content">
      <header ref={headerRef} className="flex items-center gap-4 border-b border-base-300 bg-base-200 px-2 py-1">
        <span className="font-display text-2xl leading-none">studio</span>
        <TransportControls getCode={stage.getCode} />
        {!wide && (
          <button className={clsx(paneButtonClass, 'ml-auto')} onClick={focusFinder}>
            [find]
          </button>
        )}
      </header>
      <div className="relative flex min-h-0 flex-1">
        <StageArea ref={stageRef} stage={stage} />
        <SidePane
          wide={wide}
          overlay={pane}
          title="[find]"
          viewRef={finderRef}
          getInsideElements={() => [headerRef.current!]}
          onEscape={focusStage}
        >
          <Finder
            ref={finderRef}
            patterns={patterns}
            stageId={pattern.id}
            locked={live}
            onOpen={async (id) => {
              await pane.close();
              stage.open(id);
              focusStage();
            }}
          />
        </SidePane>
      </div>
    </div>
  );
}
