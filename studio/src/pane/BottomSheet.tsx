import {
  FloatingFocusManager,
  FloatingOverlay,
  FloatingPortal,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
} from '@floating-ui/react';
import type { ReactNode } from 'react';
import { FocusArea } from '../interaction/focusArea.tsx';
import { paneButtonClass } from './SidePane.tsx';

export function BottomSheet({
  open,
  label,
  onDismiss,
  children,
}: {
  open: boolean;
  label: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const { refs, context } = useFloating({
    open,
    onOpenChange: (next) => {
      if (!next) onDismiss();
    },
  });
  const { getFloatingProps } = useInteractions([
    useDismiss(context, { escapeKey: false }),
    useRole(context, { role: 'dialog' }),
  ]);

  if (!open) return null;

  return (
    <FloatingPortal>
      <FloatingOverlay lockScroll className="z-30 flex flex-col justify-end bg-black/40">
        <FocusArea autoFocus onDismiss={onDismiss}>
          <FloatingFocusManager context={context} modal initialFocus={-1} visuallyHiddenDismiss>
            <div
              ref={refs.setFloating}
              aria-label={label}
              {...getFloatingProps()}
              className="flex h-[85vh] flex-col border-t border-base-300 bg-base-100"
            >
              <header className="flex items-center border-b border-base-300 bg-base-200 px-2">
                <span className="flex-1 font-display text-xl uppercase">{label}</span>
                {/* keyboard dismisses with Esc; kept out of the tab order */}
                <button className={paneButtonClass} tabIndex={-1} onClick={() => onDismiss()}>
                  [close]
                </button>
              </header>
              <div className="min-h-0 flex-1">{children}</div>
            </div>
          </FloatingFocusManager>
        </FocusArea>
      </FloatingOverlay>
    </FloatingPortal>
  );
}
