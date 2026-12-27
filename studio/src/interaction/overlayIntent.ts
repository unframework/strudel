import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router';

export interface OverlayIntent<R = never> {
  id: string;
  isOpen: boolean;
  show(): void;
  close(reason?: R): Promise<void>;
}

/** An overlay intent carrying a value on its history entry, e.g. a drilled-in item. */
export interface OverlayValue<T, R = never> {
  value: T | null;
  show(value: T): void;
  close(reason?: R): Promise<void>;
}

export interface OverlayOptions<R> {
  /** Runs once the entry has left history; navigation away passes no reason. */
  onClose?: (reason: R | undefined) => void;
}

interface OverlayState {
  overlays?: unknown;
  overlayValues?: Record<string, unknown>;
  overlayParents?: Record<string, string>;
}

const getStateOverlays = (state: unknown): string[] => {
  const overlays = (state as OverlayState | null)?.overlays;
  return Array.isArray(overlays) ? overlays.filter((token): token is string => typeof token === 'string') : [];
};

const OverlayParent = createContext<string | null>(null);

/** Overlays opened within `children` nest under `intent`: closing it closes them too. */
export function OverlayScope({ intent, children }: { intent: OverlayIntent; children: ReactNode }) {
  return createElement(OverlayParent.Provider, { value: intent.id }, children);
}

/**
 * An open overlay modeled as a user intent in progress: `show()` enters it by pushing
 * a same-URL history entry.
 */
export function useOverlayIntent<R = never>(options?: OverlayOptions<R>): OverlayIntent<R> {
  const { token, isOpen, show, close } = useOverlayEntry<true, R>(options);
  return useMemo(() => ({ id: token, isOpen, show: () => show(true), close }), [token, isOpen, show, close]);
}

export function useOverlayValue<T, R = never>(options?: OverlayOptions<R>): OverlayValue<T, R> {
  const { isOpen, value, show, close } = useOverlayEntry<T, R>(options);
  return useMemo(() => ({ value: isOpen ? value : null, show, close }), [isOpen, value, show, close]);
}

function useOverlayEntry<T, R>({ onClose }: OverlayOptions<R> = {}) {
  const token = useId();
  const parent = useContext(OverlayParent);

  const location = useLocation();
  const locationRef = useRef(location);
  locationRef.current = location;

  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  const state = location.state as OverlayState | null;
  const isOpen = useMemo(() => getStateOverlays(state).includes(token), [state, token]);
  const value = state?.overlayValues?.[token] as T;

  const show = useCallback(
    (next: T) => {
      const { pathname, search, hash, state } = locationRef.current;
      const prev = (state ?? {}) as OverlayState;
      const overlays = getStateOverlays(state);
      const open = overlays.includes(token);
      const newState: OverlayState = {
        ...prev,
        overlays: open ? overlays : [...overlays, token],
        overlayValues: { ...prev.overlayValues, [token]: next },
        overlayParents: parent === null ? prev.overlayParents : { ...prev.overlayParents, [token]: parent },
      };

      navigateRef.current({ pathname, search, hash }, { state: newState, replace: open });
    },
    [token, parent],
  );

  const closeWaitersRef = useRef<Array<() => void>>([]);
  const closeReasonRef = useRef<R>(undefined);

  const close = useCallback(
    (reason?: R): Promise<void> => {
      const { pathname, search, hash, state } = locationRef.current;
      const overlays = getStateOverlays(state);
      const index = overlays.indexOf(token);
      if (index === -1) return Promise.resolve();

      const parents = (state as OverlayState).overlayParents ?? {};
      const nestedUnder = (t: string): boolean =>
        parents[t] === token || (parents[t] !== undefined && nestedUnder(parents[t]));
      const above = overlays.slice(index + 1);
      closeReasonRef.current = reason;

      if (above.every(nestedUnder)) {
        navigateRef.current(-(above.length + 1));
      } else {
        const newState = {
          ...(state ?? {}),
          overlays: overlays.filter((t) => t !== token && !nestedUnder(t)),
        };

        navigateRef.current({ pathname, search, hash }, { state: newState, replace: true });
      }
      return new Promise((resolve) => closeWaitersRef.current.push(resolve));
    },
    [token],
  );

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const wasOpenRef = useRef(isOpen);

  // navigate(-1) commits async in the browser, so close() resolves only once the
  // entry has actually left history — letting callers sequence a follow-up
  // navigation after the pop instead of racing it.
  useEffect(() => {
    const closed = wasOpenRef.current && !isOpen;
    wasOpenRef.current = isOpen;
    if (!closed) return;

    const reason = closeReasonRef.current;
    closeReasonRef.current = undefined;
    onCloseRef.current?.(reason);
    const waiters = closeWaitersRef.current;
    closeWaitersRef.current = [];
    for (const resolve of waiters) resolve();
  }, [isOpen]);

  return { token, isOpen, value, show, close };
}
