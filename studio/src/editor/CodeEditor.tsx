import type { EditorView } from '@codemirror/view';
import clsx from 'clsx';
import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useOptionalSnapshot } from '../helpers/useSnapshot.ts';
import { useAutoFocus } from '../interaction/focusArea.tsx';
import { getPortalsForView, type Portal } from './widgetPortals.ts';

const noPortals: Portal[] = [];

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

  const widgetPortals = useOptionalSnapshot(view === null ? null : getPortalsForView(view), noPortals);

  // widgets can change the height of their lines
  useLayoutEffect(() => view?.requestMeasure(), [view, widgetPortals]);

  return (
    <>
      <div ref={hostRef} className={clsx('h-full overflow-hidden', className)} />
      {widgetPortals.map(({ key, dom, node }) => createPortal(node, dom, key))}
    </>
  );
}
