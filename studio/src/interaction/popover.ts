import {
  autoUpdate,
  flip,
  offset,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
  type FloatingContext,
  type Placement,
} from '@floating-ui/react';
import { useOverlayIntent, type OverlayIntent } from './overlayIntent.ts';

export interface Popover extends OverlayIntent {
  context: FloatingContext;
  triggerProps(): Record<string, unknown>;
  surfaceProps(): Record<string, unknown>;
}

export const popoverSurfaceClass = 'z-30 bg-base-200 p-2 shadow-[1ch_1ch_0_rgb(0_0_0/0.75)] outline-none';

export function usePopover(placement: Placement = 'bottom-start'): Popover {
  const intent = useOverlayIntent();

  const { refs, floatingStyles, context } = useFloating({
    open: intent.isOpen,
    onOpenChange: (nextOpen) => {
      if (nextOpen) intent.show();
      else intent.close();
    },
    placement,
    whileElementsMounted: autoUpdate,
    middleware: [offset(4), flip({ padding: 8 }), shift({ padding: 8 })],
  });

  const { getReferenceProps, getFloatingProps } = useInteractions([
    useClick(context),
    useDismiss(context),
    useRole(context, { role: 'dialog' }),
  ]);

  return {
    ...intent,
    context,
    triggerProps: () => ({ ref: refs.setReference, ...getReferenceProps() }),
    surfaceProps: () => ({ ref: refs.setFloating, style: floatingStyles, ...getFloatingProps() }),
  };
}
