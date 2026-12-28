import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useEffect, useRef } from 'react';
import { useAutoFocus } from '../interaction/focusArea.tsx';
import { viewerSetup } from './setup.ts';

export function CodeView({ code }: { code: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView>(null);
  const hadFocusRef = useRef(false);

  useEffect(() => {
    const view = new EditorView({
      parent: hostRef.current!,
      state: EditorState.create({ doc: code, extensions: viewerSetup }),
    });
    viewRef.current = view;
    if (hadFocusRef.current) view.focus();
    return () => {
      hadFocusRef.current = view.hasFocus;
      viewRef.current = null;
      view.destroy();
    };
  }, [code]);

  useAutoFocus(viewRef);

  return <div ref={hostRef} className="h-full overflow-hidden" />;
}
