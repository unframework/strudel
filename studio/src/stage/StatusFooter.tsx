import { usePendingIndicator } from '../helpers/usePendingIndicator.ts';
import { useDeck } from '../session/SessionDeckProvider.tsx';
import type { StageState } from './useStage.ts';

export function StatusFooter({ stage }: { stage: StageState }) {
  const { pattern } = stage;
  const { bootError } = useDeck();
  const showPending = usePendingIndicator(stage.status === 'loading');
  const message =
    bootError !== undefined
      ? bootError.message
      : stage.status === 'failed'
        ? `could not load: ${stage.error.message}`
        : stage.evalError;

  return (
    <footer className="flex gap-2 border-t border-base-300 bg-base-200 px-2 text-xs">
      {pattern !== undefined && (
        <span className="flex max-w-1/2 shrink-0 text-secondary">
          <span className="truncate">{pattern.name}</span>
          {stage.isModified && '*'}
        </span>
      )}
      {showPending && stage.status === 'loading' && (
        <span role="status" className="animate-pulse truncate text-secondary">
          loading…
        </span>
      )}
      {message !== null && <span className="min-w-0 whitespace-pre-wrap text-error">error: {message}</span>}
    </footer>
  );
}
