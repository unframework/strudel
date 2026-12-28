import { useRef, type ReactNode } from 'react';
import type { FocusAreaHandle } from '../interaction/focusArea.tsx';
import { useOverlayIntent } from '../interaction/overlayIntent.ts';
import { useMediaQuery } from '../helpers/useMediaQuery.ts';
import { BottomSheet } from './BottomSheet.tsx';
import { SidePane } from './SidePane.tsx';

export interface ResponsivePane {
  /** Placed where the side pane sits; the narrow sheet portals out of it. */
  node: ReactNode;
  toggle(): void;
}

/**
 * A side pane when wide, a modal bottom sheet when narrow. Either way the pane is
 * an intent that ends in `close(reason)` and funnels into `onClose`: the sheet once
 * its history entry has left, the side pane (always shown, never open) right away.
 */
export function useResponsivePane<R = never>({
  label,
  sidePaneClassName,
  onClose,
  content,
}: {
  label: string;
  /** Places the wide side pane in the parent layout; the narrow sheet is a fixed overlay. */
  sidePaneClassName?: string;
  onClose: (reason: R | undefined) => void;
  content: (close: (reason?: R) => void) => ReactNode;
}): ResponsivePane {
  const wide = useMediaQuery('(min-width: 48rem)');
  const sheet = useOverlayIntent<R>({ onClose });
  const paneRef = useRef<FocusAreaHandle>(null);

  const handleClose = (reason?: R) => (wide ? onClose(reason) : sheet.close(reason));

  const toggle = () => {
    if (wide) {
      if (paneRef.current!.hasFocus()) handleClose();
      else paneRef.current!.focus();
    } else if (sheet.isOpen) sheet.close();
    else sheet.show();
  };

  const children = content(handleClose);

  const node = wide ? (
    <SidePane ref={paneRef} className={sidePaneClassName} label={label} onDismiss={handleClose}>
      {children}
    </SidePane>
  ) : (
    <BottomSheet open={sheet.isOpen} label={label} onDismiss={handleClose}>
      {children}
    </BottomSheet>
  );

  return { node, toggle };
}
