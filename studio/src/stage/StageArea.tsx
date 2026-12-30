import clsx from 'clsx';
import { useMemo, type Ref } from 'react';
import { CodeEditor, type CodeEditorHandle } from '../editor/CodeEditor.tsx';
import { useSessionState } from '../session/SessionDeckProvider.tsx';
import type { StageState } from './useStage.ts';

const placeholder = '// SELECT PATTERN';

export function StageArea({
  stage,
  editorRef,
  className,
}: {
  stage: StageState;
  editorRef?: Ref<CodeEditorHandle>;
  className?: string;
}) {
  const { pattern } = stage;
  const session = useSessionState();
  const playing = session.live ? session.pattern : null;
  const playingHere = playing !== null && playing.id === pattern?.id;
  const { queryHaps } = session;
  const feed = useMemo(() => (playingHere ? { ...playing, queryHaps } : null), [playingHere, playing, queryHaps]);

  return (
    <main className={clsx('flex flex-col', className)}>
      <div className="focus-region min-h-0 flex-1">
        <CodeEditor
          docKey={pattern?.id ?? ''}
          initialCode={pattern?.code ?? placeholder}
          readOnly={stage.status !== 'ready'}
          playing={feed}
          onChange={stage.edit}
          ref={editorRef}
        />
      </div>
      {playing !== null && !playingHere && (
        <div role="status" className="bg-warning px-2 text-xs text-warning-content">
          another pattern is playing
        </div>
      )}
    </main>
  );
}
