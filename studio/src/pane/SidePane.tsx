import { FloatingFocusManager, useDismiss, useFloating, useInteractions, useRole } from '@floating-ui/react';
import clsx from 'clsx';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import type { Focusable } from '../editor/focusable.ts';
import type { OverlayIntent } from '../interaction/overlayIntent.ts';

export const paneButtonClass = 'btn btn-xs btn-ghost px-1 font-display text-xl font-normal uppercase';

export function SidePane({
  wide,
  overlay,
  title,
  viewRef,
  getInsideElements,
  onEscape,
  children,
}: {
  wide: boolean;
  overlay: OverlayIntent;
  title: string;
  viewRef: RefObject<Focusable | null>;
  getInsideElements?: () => Element[];
  onEscape: () => void;
  children: ReactNode;
}) {
  const open = !wide && overlay.isOpen;
  const paneRef = useRef<HTMLElement>(null);

  const { refs, context } = useFloating({
    open,
    onOpenChange: (nextOpen) => {
      if (!nextOpen) void overlay.close();
    },
  });
  const { getFloatingProps } = useInteractions([
    useDismiss(context, { enabled: !wide, outsidePress: false }),
    useRole(context, { role: 'dialog', enabled: !wide }),
  ]);

  useEffect(() => {
    if (open) viewRef.current!.focus();
  }, [open, viewRef]);

  useEffect(() => {
    if (wide && overlay.isOpen) void overlay.close();
  }, [wide, overlay]);

  const wasWideRef = useRef(wide);
  useEffect(() => {
    const narrowed = wasWideRef.current && !wide;
    wasWideRef.current = wide;
    if (narrowed && paneRef.current!.contains(document.activeElement)) overlay.show();
  }, [wide, overlay]);

  return (
    <FloatingFocusManager
      context={context}
      disabled={!open}
      modal
      initialFocus={-1}
      getInsideElements={getInsideElements}
    >
      <aside
        ref={(element) => {
          paneRef.current = element;
          refs.setFloating(element);
        }}
        aria-label={title}
        {...getFloatingProps({
          onKeyDown: (event) => wide && event.key === 'Escape' && onEscape(),
        })}
        className={clsx(
          'flex flex-col bg-base-100',
          wide ? 'w-2/5 border-l border-base-300' : 'absolute inset-0 z-10',
          !wide && !open && 'hidden',
        )}
      >
        <nav className="flex items-center border-b border-base-300 bg-base-200 px-2 py-1">
          <span className="font-display text-xl leading-none uppercase">{title}</span>
          {!wide && (
            <button className={clsx(paneButtonClass, 'ml-auto')} onClick={() => void overlay.close()}>
              [close]
            </button>
          )}
        </nav>
        <div className="min-h-0 flex-1">{children}</div>
      </aside>
    </FloatingFocusManager>
  );
}
