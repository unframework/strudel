import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useAsync } from '../helpers/async.ts';
import { useLastAsyncValue } from '../helpers/useLastAsyncValue.ts';
import { usePatternStore } from '../patterns/PatternStoreProvider.tsx';
import type { StoredPattern } from '../patterns/patternStore.ts';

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
export function useStage(id: string | undefined): StageState {
  const store = usePatternStore();
  const loadState = useAsync(id === undefined ? null : () => store.get(id), [store, id]);
  const last = useLastAsyncValue(loadState);
  const pattern = id === undefined ? undefined : last;
  const [, error, pending] = loadState;
  const ready = id === undefined || (pattern?.id === id && !pending);
  const loading = useMemo(() => (ready || id === undefined ? null : { id, error }), [ready, id, error]);

  // edits do not re-render, so the buffer is read when saving or submitting
  const draftRef = useRef<{ id: string; code: string }>(null);
  const latestRef = useRef({ store, pattern, loading });
  useLayoutEffect(() => {
    latestRef.current = { store, pattern, loading };
  });

  const edit = useCallback((code: string) => {
    const { pattern } = latestRef.current;
    if (pattern !== undefined) draftRef.current = { id: pattern.id, code };
  }, []);

  const save = useCallback(() => {
    const draft = draftRef.current;
    if (draft !== null) void latestRef.current.store.save(draft.id, draft.code);
  }, []);

  const submit = useCallback((go: (code: string, source: string) => void) => {
    const { pattern, loading } = latestRef.current;
    if (pattern === undefined || loading !== null) return;
    const draft = draftRef.current;
    go(draft?.id === pattern.id ? draft.code : pattern.code, pattern.id);
  }, []);

  return useMemo(() => ({ pattern, loading, edit, save, submit }), [pattern, loading, edit, save, submit]);
}
