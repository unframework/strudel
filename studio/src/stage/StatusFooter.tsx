import { usePendingIndicator } from '../helpers/usePendingIndicator.ts';
import type { PatternStore } from '../patterns/patternStore.ts';
import { useSessionDeckBoot, useSessionSnapshot } from '../session/SessionDeckProvider.tsx';
import { useSnapshot } from '../helpers/useSnapshot.ts';
import type { StageState } from './useStage.ts';

export function StatusFooter({ stage, store }: { stage: StageState; store: PatternStore }) {
  const patterns = useSnapshot(store);
  const { pattern, loading } = stage;
  const [, bootError] = useSessionDeckBoot();
  const { source, error } = useSessionSnapshot();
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

  return (
    <footer className="flex gap-2 border-t border-base-300 bg-base-200 px-2 text-xs">
      {pattern !== undefined && <span className="max-w-1/2 shrink-0 truncate text-secondary">{pattern.name}</span>}
      {showPending && loading !== null && loading.error === undefined && (
        <span role="status" className="animate-pulse truncate text-secondary">
          loading {nameOf(loading.id)}…
        </span>
      )}
      {message !== null && <span className="min-w-0 whitespace-pre-wrap text-error">error: {message}</span>}
    </footer>
  );
}
