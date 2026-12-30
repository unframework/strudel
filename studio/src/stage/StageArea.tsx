import clsx from 'clsx';
import { CodeEditor } from '../editor/CodeEditor.tsx';
import { useSessionState } from '../session/SessionDeckProvider.tsx';
import type { StageState } from './useStage.ts';

export function StageArea({ stage, className }: { stage: StageState; className?: string }) {
  const { pattern } = stage;
  const session = useSessionState();
  const playing = session.live ? session.pattern : null;

  return (
    <main className={clsx('flex flex-col', className)}>
      <div className="focus-region min-h-0 flex-1">
        <CodeEditor view={stage.view} className={clsx(stage.status !== 'ready' && 'opacity-50')} />
      </div>
      {playing !== null && playing.id !== pattern?.id && (
        <div role="status" className="bg-warning px-2 text-xs text-warning-content">
          another pattern is playing
        </div>
      )}
    </main>
  );
}
