import clsx from 'clsx';
import { CodeEditor } from '../editor/CodeEditor.tsx';
import { usePendingIndicator } from '../helpers/usePendingIndicator.ts';
import { SubmitArea } from '../interaction/keyboard.tsx';
import type { PatternStore } from '../patterns/patternStore.ts';
import { useSessionDeck, useSessionDeckBoot, useSessionSnapshot } from '../session/SessionDeckProvider.tsx';
import { useSnapshot } from '../helpers/useSnapshot.ts';
import type { StageState } from './useStage.ts';

const placeholder = '// SELECT PATTERN';

export function StageArea({ stage, store, className }: { stage: StageState; store: PatternStore; className?: string }) {
  const patterns = useSnapshot(store);
  const { pattern, loading } = stage;
  const [, bootError] = useSessionDeckBoot();
  const deck = useSessionDeck();
  const { live, source, error } = useSessionSnapshot();
  const showPending = usePendingIndicator(loading !== null && loading.error === undefined);
  const nameOf = (id: string) => patterns.find((p) => p.id === id)?.name ?? id;
  const message =
    bootError !== undefined
      ? bootError.message
      : loading?.error !== undefined
        ? `could not load ${nameOf(loading.id)}: ${loading.error.message}`
        : source === pattern?.id
          ? error
          : null;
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
        <footer className="flex gap-2 border-t border-base-300 bg-base-200 px-2 text-xs">
          {pattern !== undefined && <span className="max-w-1/2 shrink-0 truncate text-secondary">{pattern.name}</span>}
          {showPending && loading !== null && loading.error === undefined && (
            <span role="status" className="animate-pulse truncate text-secondary">
              loading {nameOf(loading.id)}…
            </span>
          )}
          {message !== null && <span className="min-w-0 whitespace-pre-wrap text-error">error: {message}</span>}
        </footer>
      </main>
    </SubmitArea>
  );
}
