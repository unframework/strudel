import { useEffect, useRef, useState } from 'react';

const WARM_UP_MS = 150;
const MIN_VISIBLE_MS = 400;

export function usePendingIndicator(pending: boolean): boolean {
  const [visible, setVisible] = useState(false);
  const shownAt = useRef(0);

  useEffect(() => {
    if (pending === visible) return;
    const delay = pending ? WARM_UP_MS : shownAt.current + MIN_VISIBLE_MS - Date.now();
    const timer = setTimeout(() => {
      shownAt.current = Date.now();
      setVisible(pending);
    }, delay);
    return () => clearTimeout(timer);
  }, [pending, visible]);

  return visible;
}
