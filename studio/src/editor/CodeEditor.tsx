import { isolateHistory } from '@codemirror/commands';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import clsx from 'clsx';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { useAutoFocus } from '../interaction/focusArea.tsx';
import type { TextInsert } from '../session/session.ts';
import { playing as playingExtension, type PlayingFeed } from './playing.ts';
import { editorSetup } from './setup.ts';

export interface CodeEditorHandle {
  /** Applies the inserts `transform` gives for the doc as an undo step of its own, returning the new doc. */
  rewrite(transform: (code: string) => TextInsert[]): string;
}

const readOnlyCompartment = new Compartment();
const playingCompartment = new Compartment();

export function CodeEditor({
  docKey,
  initialCode,
  readOnly = false,
  playing = null,
  onChange,
  ref,
}: {
  docKey: string;
  initialCode: string;
  readOnly?: boolean;
  playing?: PlayingFeed | null;
  onChange: (code: string) => void;
  ref?: Ref<CodeEditorHandle>;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView>(null);
  const hadFocusRef = useRef(false);
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const view = new EditorView({
      parent: hostRef.current!,
      state: EditorState.create({
        doc: initialCode,
        extensions: [
          editorSetup,
          readOnlyCompartment.of(EditorState.readOnly.of(readOnlyRef.current)),
          playingCompartment.of(playingExtension(playingRef.current)),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) onChangeRef.current(update.state.doc.toString());
          }),
        ],
      }),
    });
    viewRef.current = view;
    if (hadFocusRef.current) view.focus();
    return () => {
      hadFocusRef.current = view.hasFocus;
      viewRef.current = null;
      view.destroy();
    };
  }, [docKey, initialCode]);

  useEffect(() => {
    viewRef.current!.dispatch({ effects: readOnlyCompartment.reconfigure(EditorState.readOnly.of(readOnly)) });
  }, [readOnly]);

  useEffect(() => {
    viewRef.current!.dispatch({ effects: playingCompartment.reconfigure(playingExtension(playing)) });
  }, [playing]);

  useImperativeHandle(ref, () => ({
    rewrite(transform) {
      const view = viewRef.current!;
      const inserts = transform(view.state.doc.toString());
      if (inserts.length > 0) {
        view.dispatch({
          changes: inserts.map(({ at, text }) => ({ from: at, insert: text })),
          annotations: isolateHistory.of('full'),
        });
      }
      return view.state.doc.toString();
    },
  }));

  useAutoFocus(viewRef);

  return <div ref={hostRef} className={clsx('h-full overflow-hidden', readOnly && 'opacity-50')} />;
}
