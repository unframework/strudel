import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useEffect, useRef } from 'react';
import { useAutoFocus } from '../interaction/focusArea.tsx';
import { editorSetup } from './setup.ts';

export function CodeEditor({ initialCode, onChange }: { initialCode: string; onChange: (code: string) => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView>(null);
  const hadFocusRef = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const view = new EditorView({
      parent: hostRef.current!,
      state: EditorState.create({
        doc: initialCode,
        extensions: [
          editorSetup,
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
  }, [initialCode]);

  useAutoFocus(viewRef);

  return <div ref={hostRef} className="h-full overflow-hidden" />;
}
