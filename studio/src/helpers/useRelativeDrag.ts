import { useEffect, useEffectEvent, useRef, useState, type MouseEvent, type PointerEvent, type RefObject } from 'react';

interface RelativeDrag {
  /** Returns whether there is something to drag. */
  onStart(): boolean;
  /** Takes the horizontal movement since the last call, as a fraction of the track's width. */
  onMove(fraction: number, isFine: boolean): void;
  onCancel(): void;
  onEnd(): void;
}

/** Dragging sideways from anywhere on an element, where only the movement counts. Escape cancels. */
export function useRelativeDrag(
  trackRef: RefObject<HTMLElement | null>,
  { onStart, onMove, onCancel, onEnd }: RelativeDrag,
) {
  const pointerRef = useRef<{ id: number; x: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  function finish(settle: () => void) {
    if (pointerRef.current === null) return;
    pointerRef.current = null;
    setIsDragging(false);
    settle();
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    finish(onCancel);
  });

  useEffect(() => {
    if (!isDragging) return;
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, [isDragging]);

  const isCurrent = (event: PointerEvent) => event.pointerId === pointerRef.current?.id;

  const handlers = {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.button !== 0 || pointerRef.current !== null || !onStart()) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      pointerRef.current = { id: event.pointerId, x: event.clientX };
      setIsDragging(true);
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (!isCurrent(event)) return;
      const moved = event.clientX - pointerRef.current!.x;
      if (moved === 0) return;
      pointerRef.current!.x = event.clientX;
      onMove(moved / trackRef.current!.clientWidth, event.shiftKey);
    },
    onPointerUp: (event: PointerEvent) => isCurrent(event) && finish(onEnd),
    onPointerCancel: (event: PointerEvent) => isCurrent(event) && finish(onCancel),
    onLostPointerCapture: (event: PointerEvent) => isCurrent(event) && finish(onEnd),
    // keeps focus where it was
    onMouseDown: (event: MouseEvent) => event.preventDefault(),
  };

  return { isDragging, handlers };
}
