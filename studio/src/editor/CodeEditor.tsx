import type { EditorView } from '@codemirror/view';
import clsx from 'clsx';
import { useLayoutEffect, useRef } from 'react';
import { useAutoFocus } from '../interaction/focusArea.tsx';

export function CodeEditor({ view, className }: { view: EditorView | null; className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef(view);

  useLayoutEffect(() => {
    viewRef.current = view;
    if (view === null) return;
    hostRef.current!.appendChild(view.dom);
    view.requestMeasure();
    return () => view.dom.remove();
  }, [view]);

  useAutoFocus(viewRef);

  return <div ref={hostRef} className={clsx('h-full overflow-hidden', className)} />;
}
