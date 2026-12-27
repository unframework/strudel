import { useRef } from 'react';
import type { Focusable } from './editor/focusable.ts';
import { Finder } from './finder/Finder.tsx';
import { useOverlayValue } from './interaction/overlayIntent.ts';
import { BottomSheet } from './pane/BottomSheet.tsx';
import { paneButtonClass, SidePane } from './pane/SidePane.tsx';
import type { PatternStore } from './patterns/patternStore.ts';
import type { Stage } from './stage/stage.ts';
import { StageArea } from './stage/StageArea.tsx';
import { TransportControls } from './transport/TransportControls.tsx';
import { useKeymap } from './useKeymap.ts';
import { useMediaQuery } from './useMediaQuery.ts';
import { useSnapshot } from './useSnapshot.ts';

export function Studio({ store, stage }: { store: PatternStore; stage: Stage }) {
  const patterns = useSnapshot(store);
  const pattern = useSnapshot(stage);
  const wide = useMediaQuery('(min-width: 48rem)');
  const editorRef = useRef<Focusable>(null);
  const finderRef = useRef<Focusable>(null);

  const focusEditor = () => editorRef.current!.focus();
  const sheet = useOverlayValue<'find'>({ onClose: focusEditor });

  const toggleFinder = () => {
    if (wide) finderRef.current!.focus();
    else if (sheet.value === 'find') void sheet.close();
    else sheet.show('find');
  };

  useKeymap({
    'Mod-p': toggleFinder,
  });

  const finder = (
    <Finder
      ref={finderRef}
      patterns={patterns}
      loadedId={pattern.id}
      onLoad={async (id) => {
        await sheet.close();
        stage.load(id);
        if (wide) focusEditor();
      }}
    />
  );

  return (
    <div className="flex h-full flex-col bg-base-100 text-base-content">
      <header className="flex items-center gap-4 border-b border-base-300 bg-base-200 px-2 py-1">
        <span className="font-display text-2xl leading-none">studio</span>
        <TransportControls stage={stage} />
        <div className="ml-auto flex gap-2">
          <button className={paneButtonClass} onClick={toggleFinder}>
            [find]
          </button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <StageArea editorRef={editorRef} stage={stage} store={store} />
        {wide && (
          <SidePane label="find" onDismiss={focusEditor}>
            {finder}
          </SidePane>
        )}
      </div>
      {!wide && (
        <BottomSheet open={sheet.value === 'find'} label="find" onDismiss={() => void sheet.close()}>
          {finder}
        </BottomSheet>
      )}
    </div>
  );
}
