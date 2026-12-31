import type { Text } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { loadDoc, rewrite, setPlaying, setReadOnly, useEditorView, type Source } from '../editor/editorView.ts';
import { useAsync } from '../helpers/async.ts';
import { useLastAsyncValue } from '../helpers/useLastAsyncValue.ts';
import { usePatternStore } from '../patterns/PatternStoreProvider.tsx';
import type { StoredPattern } from '../patterns/patternStore.ts';
import type { TextInsert } from '../session/session.ts';
import { useSessionState } from '../session/SessionDeckProvider.tsx';

const placeholder = '// SELECT PATTERN';

interface StageMeta {
  patternId: string;
  editorMeta?: unknown;
}

const isStageMeta = (meta: unknown): meta is StageMeta =>
  typeof meta === 'object' && meta !== null && 'patternId' in meta;

const readStageMeta = (meta: unknown): StageMeta | null => (isStageMeta(meta) ? meta : null);

/** Progress of the wanted pattern `id` towards the stage. */
export type StageStatus =
  | { status: 'empty' }
  | { status: 'loading'; id: string }
  | { status: 'failed'; id: string; error: Error }
  | {
      status: 'ready';
      id: string;
      rewrite: (transform: (code: string) => TextInsert[]) => Source;
    };

export type StageState = StageStatus & {
  /** The last loaded pattern, kept on stage while the next one loads or after it fails. */
  pattern: StoredPattern | undefined;
  view: EditorView | null;
  isModified: boolean;
  isAnotherPlaying: boolean;
  /** Why the last evaluation of the pattern on stage failed. */
  evalError: string | null;
  save: () => void;
};

/** The pattern `id` on stage: the wanted id comes from outside (the route), its loading is observed here. */
export function useStage(id: string | undefined): StageState {
  const store = usePatternStore();
  const loadState = useAsync(id === undefined ? null : () => store.get(id), [store, id]);
  const last = useLastAsyncValue(loadState);
  const pattern = id === undefined ? undefined : last;
  const [, error, pending] = loadState;

  const savedRef = useRef<Text>(null);
  const [isModified, setIsModified] = useState(false);
  const onDocChange = useCallback((doc: Text) => setIsModified(!doc.eq(savedRef.current!)), []);
  const view = useEditorView(onDocChange);
  const latestRef = useRef({ store, pattern, view });
  useLayoutEffect(() => {
    latestRef.current = { store, pattern, view };
  });

  const status = useMemo((): StageStatus => {
    if (id === undefined) return { status: 'empty' };
    if (pattern?.id === id && !pending && view !== null) {
      return {
        status: 'ready',
        id,
        rewrite: (transform) => {
          const { code, meta: editorMeta } = rewrite(view, transform);
          return { code, meta: { patternId: id, editorMeta } satisfies StageMeta };
        },
      };
    }
    if (error !== undefined && !pending) return { status: 'failed', id, error };
    return { status: 'loading', id };
  }, [id, pattern, pending, error, view]);

  useLayoutEffect(() => {
    if (view === null) return;
    loadDoc(view, pattern?.code ?? placeholder);
    savedRef.current = view.state.doc;
    setIsModified(false);
  }, [view, pattern]);

  const editable = status.status === 'ready';
  useLayoutEffect(() => {
    if (view !== null) setReadOnly(view, !editable);
  }, [view, editable]);

  const { live, pattern: evaluated, lastEval, queryHaps } = useSessionState();
  const playing = live ? evaluated : null;
  const playingMeta = readStageMeta(playing?.meta);
  const isAnotherPlaying = playing !== null && playingMeta?.patternId !== pattern?.id;
  const evalError =
    lastEval !== null && readStageMeta(lastEval.meta)?.patternId === pattern?.id ? lastEval.error : null;

  useLayoutEffect(() => {
    if (view === null) return;
    const isPlayingHere = playing !== null && playingMeta !== null && !isAnotherPlaying;
    setPlaying(view, isPlayingHere ? { ...playing, meta: playingMeta.editorMeta, queryHaps } : null);
  }, [view, playing, playingMeta, isAnotherPlaying, queryHaps]);

  const save = useCallback(() => {
    const { store, pattern, view } = latestRef.current;
    if (pattern === undefined || view === null || view.state.doc.eq(savedRef.current!)) return;
    savedRef.current = view.state.doc;
    void store.save(pattern.id, view.state.doc.toString());
    setIsModified(false);
  }, []);

  return useMemo(
    () => ({ ...status, pattern, view, isModified, isAnotherPlaying, evalError, save }),
    [status, pattern, view, isModified, isAnotherPlaying, evalError, save],
  );
}
