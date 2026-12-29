import { useMemo, useRef } from 'react';
import { useMatch, useNavigate } from 'react-router';
import { Finder } from './finder/Finder.tsx';
import { createPatternSearch, randomLatency } from './finder/patternSearch.ts';
import { FocusArea, type FocusAreaHandle } from './interaction/focusArea.tsx';
import { useWindowKeymap } from './interaction/keyboard.tsx';
import { useResponsivePane } from './pane/responsivePane.tsx';
import { paneButtonClass } from './pane/SidePane.tsx';
import type { LoadPattern } from './patterns/loadPattern.ts';
import type { PatternStore } from './patterns/patternStore.ts';
import { StageArea } from './stage/StageArea.tsx';
import { StatusFooter } from './stage/StatusFooter.tsx';
import { useStage } from './stage/useStage.ts';
import { TransportControls } from './transport/TransportControls.tsx';
import { useSnapshot } from './helpers/useSnapshot.ts';

export function Studio({ store, loadPattern }: { store: PatternStore; loadPattern: LoadPattern }) {
  const patterns = useSnapshot(store);
  const id = useMatch('/p/:id')?.params.id;
  const navigate = useNavigate();
  const stage = useStage(store, loadPattern, id);
  const stageRef = useRef<FocusAreaHandle>(null);
  const search = useMemo(() => createPatternSearch(patterns, randomLatency), [patterns]);

  const finderPane = useResponsivePane<{ load: string }>({
    label: 'find',
    sidePaneClassName: 'w-2/5 border-l border-base-300',
    onClose: (reason) => {
      if (reason && reason.load !== id) {
        stage.save();
        navigate(`/p/${reason.load}`);
      }
      stageRef.current!.focus();
    },
    content: (close) => (
      <Finder
        search={search}
        loadPattern={loadPattern}
        loadedId={stage.pattern?.id}
        onLoad={(id) => close({ load: id })}
      />
    ),
  });

  useWindowKeymap({
    'Mod-p': finderPane.toggle,
  });

  return (
    <div className="flex h-full flex-col bg-base-100 text-base-content">
      <header className="flex items-center gap-4 border-b border-base-300 bg-base-200 px-2 py-1">
        <span className="font-display text-2xl leading-none">studio</span>
        <TransportControls stage={stage} />
        <div className="ml-auto flex gap-2">
          <button className={paneButtonClass} onClick={finderPane.toggle}>
            [find]
          </button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <FocusArea ref={stageRef} autoFocus>
          <StageArea className="min-w-0 flex-1" stage={stage} store={store} />
        </FocusArea>
        {finderPane.node}
      </div>
      <StatusFooter stage={stage} store={store} />
    </div>
  );
}
