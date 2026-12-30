import clsx from 'clsx';
import { useEffect, useRef } from 'react';
import { useMatch, useNavigate } from 'react-router';
import { ControllerIndicator } from './controller/ControllerIndicator.tsx';
import type { CodeEditorHandle } from './editor/CodeEditor.tsx';
import { Finder } from './finder/Finder.tsx';
import { FocusArea, type FocusAreaHandle } from './interaction/focusArea.tsx';
import { useWindowKeymap } from './interaction/keyboard.tsx';
import { useResponsivePane } from './pane/responsivePane.tsx';
import { paneButtonClass } from './pane/SidePane.tsx';
import { SyncIndicator } from './patterns/SyncIndicator.tsx';
import { useDeck } from './session/SessionDeckProvider.tsx';
import { SettingsView } from './settings/SettingsView.tsx';
import { StageArea } from './stage/StageArea.tsx';
import { StatusFooter } from './stage/StatusFooter.tsx';
import { useStage } from './stage/useStage.ts';
import { TransportControls } from './transport/TransportControls.tsx';

const paneLabels = { find: 'find', settings: 'settings' };
type PaneView = keyof typeof paneLabels;
const paneViews = Object.keys(paneLabels) as PaneView[];

export function Studio() {
  const id = useMatch('/p/:id')?.params.id;
  const navigate = useNavigate();
  const stage = useStage(id);
  const stageRef = useRef<FocusAreaHandle>(null);
  const editorRef = useRef<CodeEditorHandle>(null);

  const pane = useResponsivePane<PaneView, { load: string }>({
    labels: paneLabels,
    initialTab: 'find',
    sidePaneClassName: 'w-2/5 border-l border-base-300',
    onClose: (reason) => {
      if (reason && reason.load !== id) {
        stage.save();
        navigate(`/p/${reason.load}`);
      }
      stageRef.current!.focus();
    },
    content: (view, close) =>
      view === 'find' ? (
        <Finder loadedId={stage.pattern?.id} onLoad={(id) => close({ load: id })} />
      ) : (
        <SettingsView onDone={() => close()} />
      ),
  });

  const deck = useDeck();
  const onGo =
    deck.isReady && stage.status === 'ready'
      ? () => {
          const code = editorRef.current!.rewrite(deck.prepare);
          stage.save();
          void deck.play(code, stage.id);
        }
      : undefined;

  const { save } = stage;
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') save();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [save]);

  useWindowKeymap({
    'Mod-p': () => pane.toggle('find'),
    'Mod-,': () => pane.toggle('settings'),
    'Mod-s': save,
    'Mod-enter': () => onGo?.(),
    'Mod-.': () => {
      if (deck.isReady) deck.stop();
    },
  });

  return (
    <div className="flex h-full flex-col bg-base-100 text-base-content">
      <header className="flex items-center gap-4 border-b border-base-300 bg-base-200 px-2 py-1">
        <span className="font-display text-2xl leading-none">studio</span>
        <TransportControls onGo={onGo} />
        <div className="ml-auto flex gap-2">
          <ControllerIndicator />
          <SyncIndicator />
          {paneViews.map((view) => (
            <button
              key={view}
              className={clsx(paneButtonClass, pane.selectedTab === view && 'bg-base-content text-base-100')}
              aria-pressed={pane.selectedTab === null ? undefined : pane.selectedTab === view}
              onClick={() => pane.toggle(view)}
            >
              [{paneLabels[view]}]
            </button>
          ))}
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <FocusArea ref={stageRef} autoFocus>
          <StageArea className="min-w-0 flex-1" stage={stage} editorRef={editorRef} />
        </FocusArea>
        {pane.node}
      </div>
      <StatusFooter stage={stage} />
    </div>
  );
}
