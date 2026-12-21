import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useEffect, useRef } from 'react';
import { viewerSetup } from './setup.ts';

export function CodeView({ code }: { code: string }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const view = new EditorView({
      parent: hostRef.current!,
      state: EditorState.create({ doc: code, extensions: viewerSetup }),
    });
    return () => view.destroy();
  }, [code]);

  return <div ref={hostRef} className="h-full overflow-hidden" />;
}
