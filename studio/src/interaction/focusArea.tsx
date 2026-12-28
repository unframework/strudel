import {
  cloneElement,
  createContext,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';

export interface Focusable {
  focus(): void;
}

export interface FocusAreaHandle extends Focusable {
  hasFocus(): boolean;
}

const ARRIVAL_TOLERANCE_MS = 50;

/**
 * One request to move focus into an area, answered by its home if it arrives
 * while the entry is fresh. Counting the mounted homes catches several at once,
 * and once landed a remounting home leaves focus where it is.
 */
class Entry {
  readonly at: number;
  #homes = 0;
  #landed = false;

  constructor(at = performance.now()) {
    this.at = at;
  }

  #isFresh() {
    return performance.now() - this.at < ARRIVAL_TOLERANCE_MS;
  }

  /** Lands via `land`, retrying each frame while it returns false and the entry is fresh. */
  serve(land: () => boolean) {
    if (!this.#isFresh()) return undefined;
    this.#homes += 1;
    if (this.#homes > 1) console.warn('FocusArea entered with several homes');
    let rafId = 0;
    const attempt = () => {
      this.#landed = land();
      if (!this.#landed && this.#isFresh()) rafId = requestAnimationFrame(attempt);
    };
    if (this.#homes === 1 && !this.#landed) attempt();
    return () => {
      cancelAnimationFrame(rafId);
      this.#homes -= 1;
    };
  }
}

/** The current entry of the enclosing area: null until it is entered, undefined outside any area. */
const AreaEntry = createContext<Entry | null | undefined>(undefined);

/**
 * Placed by a parent around content that attention moves into and back out of:
 * `focus()` enters it, landing on its home, and Esc inside calls `onDismiss`
 * unless something deeper already handled it. With `autoFocus`, a top-level area
 * is entered on mount and a nested one is the home of the area around it.
 */
export function FocusArea({
  ref,
  autoFocus = false,
  onDismiss,
  children,
}: {
  ref?: Ref<FocusAreaHandle>;
  autoFocus?: boolean;
  onDismiss?: () => void;
  children: ReactNode;
}) {
  const parent = useContext(AreaEntry);
  const [entry, setEntry] = useState(() => (autoFocus && parent === undefined ? new Entry() : null));
  const boxRef = useRef<HTMLDivElement>(null);

  useImperativeHandle(
    ref,
    () => ({ focus: () => setEntry(new Entry()), hasFocus: () => boxRef.current!.contains(document.activeElement) }),
    [],
  );

  useEffect(() => {
    if (!autoFocus || !parent) return undefined;
    return parent.serve(() => {
      setEntry(new Entry(parent.at));
      return true;
    });
  }, [autoFocus, parent]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (onDismiss === undefined || event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.key !== 'Escape' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    onDismiss();
  };

  return (
    <AreaEntry.Provider value={entry}>
      <div ref={boxRef} className="contents" onKeyDown={onKeyDown}>
        {children}
      </div>
    </AreaEntry.Provider>
  );
}

/**
 * Makes `ref` the home of the enclosing FocusArea, focused on each entry; outside
 * any area it focuses on mount like `autoFocus`.
 */
export function useAutoFocus<T extends Focusable>(ref: RefObject<T | null>, onFocus?: (target: T) => void) {
  const areaEntry = useContext(AreaEntry);
  const [mountEntry] = useState(() => new Entry());
  const entry = areaEntry === undefined ? mountEntry : areaEntry;
  const onFocusRef = useRef(onFocus);
  onFocusRef.current = onFocus;

  useEffect(
    () =>
      entry?.serve(() => {
        if (ref.current === null) return false;
        ref.current.focus();
        onFocusRef.current?.(ref.current);
        return true;
      }),
    [entry, ref],
  );
}

/** Makes its child element the home of the FocusArea it is placed in. */
export function AutoFocus<T extends HTMLElement>({
  onFocus,
  children,
}: {
  onFocus?: (element: T) => void;
  children: ReactElement<{ ref?: Ref<T> }>;
}) {
  const ref = useRef<T>(null);
  useAutoFocus(ref, onFocus);
  return cloneElement(children, { ref });
}
