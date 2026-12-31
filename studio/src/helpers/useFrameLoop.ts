import { useEffect, useLayoutEffect, useRef } from 'react';

/** Calls the latest `onFrame` on every animation frame while mounted. */
export function useFrameLoop(onFrame: () => void) {
  const onFrameRef = useRef(onFrame);
  useLayoutEffect(() => {
    onFrameRef.current = onFrame;
  });

  useEffect(() => {
    let frame = requestAnimationFrame(function loop() {
      frame = requestAnimationFrame(loop);
      onFrameRef.current();
    });
    return () => cancelAnimationFrame(frame);
  }, []);
}
