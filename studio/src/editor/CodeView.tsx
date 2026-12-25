import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import type { Focusable } from './focusable.ts';
import { viewerSetup } from './setup.ts';

export function CodeView({ code, ref }: { code: string; ref?: Ref<Focusable> }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView>(null);

  useImperativeHandle(ref, () => ({ focus: () => viewRef.current!.focus() }), []);

  useEffect(() => {
    const view = new EditorView({
      parent: hostRef.current!,
      state: EditorState.create({ doc: code, extensions: viewerSetup }),
    });
    viewRef.current = view;
    return () => view.destroy();
  }, [code]);

  return <div ref={hostRef} className="h-full overflow-hidden" />;
}
