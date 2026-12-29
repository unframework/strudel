import clsx from 'clsx';
import { CodeEditor } from '../editor/CodeEditor.tsx';
import { SubmitArea } from '../interaction/keyboard.tsx';
import type { PatternStore } from '../patterns/patternStore.ts';
import { useSessionDeck, useSessionSnapshot } from '../session/SessionDeckProvider.tsx';
import { useSnapshot } from '../helpers/useSnapshot.ts';
import type { StageState } from './useStage.ts';

const placeholder = '// SELECT PATTERN';

export function StageArea({ stage, store, className }: { stage: StageState; store: PatternStore; className?: string }) {
  const patterns = useSnapshot(store);
  const { pattern, loading } = stage;
  const deck = useSessionDeck();
  const { live, source } = useSessionSnapshot();
  const playing = live && source !== pattern?.id ? patterns.find((p) => p.id === source) : undefined;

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
        {playing !== undefined && (
          <div role="status" className="bg-warning px-2 text-xs text-warning-content">
            another pattern is playing: {playing.name}
          </div>
        )}
      </main>
    </SubmitArea>
  );
}
