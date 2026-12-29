import clsx from 'clsx';
import { useMemo } from 'react';
import { CodeEditor } from '../editor/CodeEditor.tsx';
import { useSessionState } from '../session/SessionDeckProvider.tsx';
import type { StageState } from './useStage.ts';

const placeholder = '// SELECT PATTERN';

export function StageArea({ stage, className }: { stage: StageState; className?: string }) {
  const { pattern } = stage;
  const { live, source, playing, queryHaps } = useSessionState();
  const playingAnother = live && source !== pattern?.id;
  const highlights = useMemo(
    () => (live && playing !== null && playing.source === pattern?.id ? { ...playing, queryHaps } : null),
    [live, playing, pattern?.id, queryHaps],
  );

  return (
    <main className={clsx('flex flex-col', className)}>
      <div className="focus-region min-h-0 flex-1">
        <CodeEditor
          docKey={pattern?.id ?? ''}
          initialCode={pattern?.code ?? placeholder}
          readOnly={stage.status !== 'ready'}
          highlights={highlights}
          onChange={stage.edit}
        />
      </div>
      {playingAnother && (
        <div role="status" className="bg-warning px-2 text-xs text-warning-content">
          another pattern is playing
        </div>
      )}
    </main>
  );
}
