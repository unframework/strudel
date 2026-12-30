import { Compartment, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import clsx from 'clsx';
import { useEffect, useRef } from 'react';
import { useAutoFocus } from '../interaction/focusArea.tsx';
import { cueIdChanges, playing as playingExtension, type PlayingFeed } from './playing.ts';
import { editorSetup } from './setup.ts';

const readOnlyCompartment = new Compartment();
const playingCompartment = new Compartment();

export function CodeEditor({
  docKey,
  initialCode,
  readOnly = false,
  playing = null,
  onChange,
}: {
  docKey: string;
  initialCode: string;
  readOnly?: boolean;
  playing?: PlayingFeed | null;
  onChange: (code: string) => void;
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
    const view = viewRef.current!;
    view.dispatch({
      changes: cueIdChanges(view.state, playing) ?? undefined,
      effects: playingCompartment.reconfigure(playingExtension(playing)),
    });
  }, [playing]);

  useAutoFocus(viewRef);

  return <div ref={hostRef} className={clsx('h-full overflow-hidden', readOnly && 'opacity-50')} />;
}
