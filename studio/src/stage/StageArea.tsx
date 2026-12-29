import clsx from 'clsx';
import { CodeEditor } from '../editor/CodeEditor.tsx';
import { SubmitArea } from '../interaction/keyboard.tsx';
import { useSessionDeck, useSessionSnapshot } from '../session/SessionDeckProvider.tsx';
import type { StageState } from './useStage.ts';

const placeholder = '// SELECT PATTERN';

export function StageArea({ stage, className }: { stage: StageState; className?: string }) {
  const { pattern, loading } = stage;
  const deck = useSessionDeck();
  const { live, source } = useSessionSnapshot();
  const playingAnother = live && source !== pattern?.id;

  const go = () => deck && stage.submit(deck.go);

  return (
    <SubmitArea onSubmit={go}>
      <main className={clsx('flex flex-col', className)}>
        <div className="focus-region min-h-0 flex-1">
          <CodeEditor
            docKey={pattern?.id ?? ''}
            initialCode={pattern?.code ?? placeholder}
            readOnly={pattern === undefined || loading !== null}
            onChange={stage.edit}
          />
        </div>
        {playingAnother && (
          <div role="status" className="bg-warning px-2 text-xs text-warning-content">
            another pattern is playing
          </div>
        )}
      </main>
    </SubmitArea>
  );
}
