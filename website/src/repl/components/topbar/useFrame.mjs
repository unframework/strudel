import { useEffect, useRef } from 'react';

export function useFrame(callback, isActive) {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    if (!isActive) {
      return undefined;
    }
    let frame;
    const tick = () => {
      callbackRef.current();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isActive]);
}
