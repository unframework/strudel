import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import type { Focusable } from './focusable.ts';
import { editorSetup } from './setup.ts';

export function CodeEditor({
  initialCode,
  onChange,
  ref,
}: {
  initialCode: string;
  onChange: (code: string) => void;
  ref?: Ref<Focusable>;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useImperativeHandle(ref, () => ({ focus: () => viewRef.current!.focus() }), []);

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
    view.focus();
    return () => view.destroy();
  }, [initialCode]);

  return <div ref={hostRef} className="h-full overflow-hidden" />;
}
