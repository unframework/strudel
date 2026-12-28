import { useRef } from 'react';
import { useAsync } from '../helpers/async.ts';
import { useLastAsyncValue } from '../helpers/useLastAsyncValue.ts';
import type { LoadPattern } from '../patterns/loadPattern.ts';
import type { PatternStore, StoredPattern } from '../patterns/patternStore.ts';

export interface StageState {
  /** The last loaded pattern, kept on stage while the next one loads or after it fails. */
  pattern: StoredPattern | undefined;
  /** The wanted pattern while it is not on stage yet: pending, or failed with `error`. */
  loading: { id: string; error: Error | undefined } | null;
  edit: (code: string) => void;
  /** Writes the edited buffer back to the store, e.g. before switching away. */
  save: () => void;
  submit: (go: (code: string, source: string) => void) => void;
}

/** The pattern `id` on stage: the wanted id comes from outside (the route), its loading is observed here. */
export function useStage(store: PatternStore, loadPattern: LoadPattern, id: string | undefined): StageState {
  const loadState = useAsync(id === undefined ? null : () => loadPattern(id), [id]);
  const last = useLastAsyncValue(loadState);
  const pattern = id === undefined ? undefined : last;
  const [, error, pending] = loadState;
  const loading = id === undefined || (pattern?.id === id && !pending) ? null : { id, error };

  // edits do not re-render, so the buffer is read when saving or submitting
  const draftRef = useRef<{ id: string; code: string }>(null);

  return {
    pattern,
    loading,
    edit: (next) => {
      if (pattern !== undefined) draftRef.current = { id: pattern.id, code: next };
    },
    save: () => {
      const draft = draftRef.current;
      if (draft !== null) store.save(draft.id, draft.code);
    },
    submit: (go) => {
      if (pattern === undefined || loading !== null) return;
      const draft = draftRef.current;
      go(draft?.id === pattern.id ? draft.code : pattern.code, pattern.id);
    },
  };
}
