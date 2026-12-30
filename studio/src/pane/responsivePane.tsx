import { useRef, useState, type ReactNode } from 'react';
import type { FocusAreaHandle } from '../interaction/focusArea.tsx';
import { useOverlayValue } from '../interaction/overlayIntent.ts';
import { useMediaQuery } from '../helpers/useMediaQuery.ts';
import { BottomSheet } from './BottomSheet.tsx';
import { SidePane } from './SidePane.tsx';

export interface ResponsivePane<V> {
  /** Placed where the side pane sits; the narrow sheet portals out of it. */
  node: ReactNode;
  /** The side pane's tab; null when narrow, where views open as a sheet instead. */
  selectedTab: V | null;
  toggle(view: V): void;
}

/**
 * A side pane of tabbed views when wide, a modal bottom sheet opened on one view
 * when narrow. Either way the pane is an intent that ends in `close(reason)` and
 * funnels into `onClose`: the sheet once its history entry has left, the side pane
 * (always shown, never open) right away.
 */
export function useResponsivePane<V extends string, R = never>({
  labels,
  initialTab,
  sidePaneClassName,
  onClose,
  content,
}: {
  labels: Record<V, string>;
  initialTab: V;
  /** Places the wide side pane in the parent layout; the narrow sheet is a fixed overlay. */
  sidePaneClassName?: string;
  onClose: (reason: R | undefined) => void;
  content: (view: V, close: (reason?: R) => void) => ReactNode;
}): ResponsivePane<V> {
  const wide = useMediaQuery('(min-width: 48rem)');
  const [tab, setTab] = useState(initialTab);
  const sheet = useOverlayValue<V, R>({ onClose });
  const paneRef = useRef<FocusAreaHandle>(null);

  const handleClose = (reason?: R) => (wide ? onClose(reason) : sheet.close(reason));

  const toggle = (view: V) => {
    if (wide) {
      if (view === tab && paneRef.current!.hasFocus()) {
        handleClose();
      } else {
        setTab(view);
        paneRef.current!.focus();
      }
    } else if (view === sheet.value) sheet.close();
    else sheet.show(view);
  };

  const node = wide ? (
    <SidePane ref={paneRef} className={sidePaneClassName} label={labels[tab]} onDismiss={handleClose}>
      {content(tab, handleClose)}
    </SidePane>
  ) : (
    sheet.value !== null && (
      <BottomSheet key={sheet.value} label={labels[sheet.value]} onDismiss={handleClose}>
        {content(sheet.value, handleClose)}
      </BottomSheet>
    )
  );

  return { node, selectedTab: wide ? tab : null, toggle };
}
