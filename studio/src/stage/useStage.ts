import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useAsync } from '../helpers/async.ts';
import { useLastAsyncValue } from '../helpers/useLastAsyncValue.ts';
import { usePatternStore } from '../patterns/PatternStoreProvider.tsx';
import type { StoredPattern } from '../patterns/patternStore.ts';

/** Progress of the wanted pattern `id` towards the stage. */
export type StageStatus =
  | { status: 'empty' }
  | { status: 'loading'; id: string }
  | { status: 'failed'; id: string; error: Error }
  | { status: 'ready'; id: string; getCurrentCode: () => string };

export type StageState = StageStatus & {
  /** The last loaded pattern, kept on stage while the next one loads or after it fails. */
  pattern: StoredPattern | undefined;
  isModified: boolean;
  edit: (code: string) => void;
  /** Writes the edited buffer back to the store, e.g. before switching away. */
  save: () => void;
};

/** The pattern `id` on stage: the wanted id comes from outside (the route), its loading is observed here. */
export function useStage(id: string | undefined): StageState {
  const store = usePatternStore();
  const loadState = useAsync(id === undefined ? null : () => store.get(id), [store, id]);
  const last = useLastAsyncValue(loadState);
  const pattern = id === undefined ? undefined : last;
  const [, error, pending] = loadState;

  // edits do not re-render, so the buffer is read when saving or playing
  const draftRef = useRef<{ id: string; code: string }>(null);
  const [modifiedId, setModifiedId] = useState<string | null>(null);
  const latestRef = useRef({ store, pattern });
  useLayoutEffect(() => {
    latestRef.current = { store, pattern };
  });

  const status = useMemo((): StageStatus => {
    if (id === undefined) return { status: 'empty' };
    if (pattern?.id === id && !pending) {
      const getCurrentCode = () => {
        const draft = draftRef.current;
        return draft?.id === id ? draft.code : pattern.code;
      };
      return { status: 'ready', id, getCurrentCode };
    }
    if (error !== undefined && !pending) return { status: 'failed', id, error };
    return { status: 'loading', id };
  }, [id, pattern, pending, error]);

  const edit = useCallback((code: string) => {
    const { pattern } = latestRef.current;
    if (pattern === undefined) return;
    draftRef.current = { id: pattern.id, code };
    setModifiedId(pattern.id);
  }, []);

  const save = useCallback(() => {
    const draft = draftRef.current;
    if (draft === null) return;
    void latestRef.current.store.save(draft.id, draft.code);
    setModifiedId((id) => (id === draft.id ? null : id));
  }, []);

  const isModified = modifiedId === pattern?.id;
  return useMemo(() => ({ ...status, pattern, isModified, edit, save }), [status, pattern, isModified, edit, save]);
}
