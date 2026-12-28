import { Compartment, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import clsx from 'clsx';
import { useEffect, useRef } from 'react';
import { useAutoFocus } from '../interaction/focusArea.tsx';
import { editorSetup } from './setup.ts';

const readOnlyCompartment = new Compartment();

export function CodeEditor({
  docKey,
  initialCode,
  readOnly = false,
  onChange,
}: {
  docKey: string;
  initialCode: string;
  readOnly?: boolean;
  onChange: (code: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView>(null);
  const hadFocusRef = useRef(false);
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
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

  useAutoFocus(viewRef);

  return <div ref={hostRef} className={clsx('h-full overflow-hidden', readOnly && 'opacity-50')} />;
}
