import { FloatingFocusManager, useFloating, useInteractions, useRole } from '@floating-ui/react';
import clsx from 'clsx';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import type { Focusable } from '../editor/focusable.ts';
import { useOverlayIntent, type OverlayIntent } from '../interaction/overlayIntent.ts';
import { useMediaQuery } from '../useMediaQuery.ts';

export const paneButtonClass = 'btn btn-xs btn-ghost px-1 font-display text-xl font-normal uppercase';

export interface Pane {
  wide: boolean;
  overlay: OverlayIntent;
  visible: boolean;
}

export function usePane(): Pane {
  const wide = useMediaQuery('(min-width: 48rem)');
  const overlay = useOverlayIntent();
  return { wide, overlay, visible: wide || overlay.isOpen };
}

export function SidePane({
  pane: { wide, overlay, visible },
  title,
  viewRef,
  getInsideElements,
  onExit,
  children,
}: {
  pane: Pane;
  title: string;
  viewRef: RefObject<Focusable | null>;
  getInsideElements?: () => Element[];
  onExit: () => void;
  children: ReactNode;
}) {
  const open = !wide && overlay.isOpen;
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;

  const { refs, context } = useFloating({ open });
  const { getFloatingProps } = useInteractions([useRole(context, { role: 'dialog', enabled: !wide })]);

  useEffect(() => {
    if (open) viewRef.current!.focus();
  }, [open, viewRef]);

  const wasOpenRef = useRef(overlay.isOpen);
  useEffect(() => {
    if (wasOpenRef.current && !overlay.isOpen && !wide) onExitRef.current();
    wasOpenRef.current = overlay.isOpen;
  }, [overlay.isOpen, wide]);

  return (
    <FloatingFocusManager
      context={context}
      disabled={!open}
      modal
      initialFocus={-1}
      returnFocus={false}
      getInsideElements={getInsideElements}
    >
      <aside
        ref={refs.setFloating}
        aria-label={title}
        {...getFloatingProps({
          onKeyDown: (event) => {
            if (event.defaultPrevented || event.key !== 'Escape') return;
            event.preventDefault();
            if (wide) onExit();
            else void overlay.close();
          },
        })}
        className={clsx(
          'flex flex-col bg-base-100',
          wide ? 'w-2/5 border-l border-base-300' : 'absolute inset-0 z-10',
          !visible && 'hidden',
        )}
      >
        {children}
      </aside>
    </FloatingFocusManager>
  );
}
