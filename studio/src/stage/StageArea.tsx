import clsx from 'clsx';
import type { Ref } from 'react';
import { CodeEditor } from '../editor/CodeEditor.tsx';
import type { Focusable } from '../editor/focusable.ts';
import { SubmitArea } from '../interaction/keyAreas.tsx';
import type { PatternStore } from '../patterns/patternStore.ts';
import { useSessionDeck, useSessionDeckBoot, useSessionSnapshot } from '../session/SessionDeckProvider.tsx';
import { useSnapshot } from '../useSnapshot.ts';
import type { Stage } from './stage.ts';

export function StageArea({
  stage,
  store,
  editorRef,
  className,
}: {
  stage: Stage;
  store: PatternStore;
  editorRef?: Ref<Focusable>;
  className?: string;
}) {
  const patterns = useSnapshot(store);
  const pattern = useSnapshot(stage);
  const boot = useSessionDeckBoot();
  const deck = useSessionDeck();
  const { live, source, error } = useSessionSnapshot();
  const message = boot.status === 'rejected' ? boot.error : source === pattern.id ? error : null;
  const playing = live && source !== pattern.id ? patterns.find((p) => p.id === source) : undefined;

  const go = () => deck?.go(stage.getCode(), stage.getSnapshot().id);

  return (
    <SubmitArea onSubmit={go}>
      <main className={clsx('flex flex-col', className)}>
        <div className="focus-region min-h-0 flex-1">
          <CodeEditor key={pattern.id} ref={editorRef} initialCode={pattern.code} onChange={stage.edit} />
        </div>
        {playing !== undefined && (
          <div role="status" className="bg-warning px-2 text-xs text-warning-content">
            another pattern is playing: {playing.name}
          </div>
        )}
        <footer className="flex gap-2 border-t border-base-300 bg-base-200 px-2 text-xs">
          <span className="max-w-1/2 shrink-0 truncate text-secondary">{pattern.name}</span>
          {message !== null && <span className="min-w-0 whitespace-pre-wrap text-error">error: {message}</span>}
        </footer>
      </main>
    </SubmitArea>
  );
}
