import {
  cloneElement,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useMemo,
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

/** Tries to focus the home; false while it is not rendered yet. */
type Landing = () => boolean;

const ARRIVAL_TOLERANCE_MS = 50;

function arrive(land: Landing) {
  const deadline = performance.now() + ARRIVAL_TOLERANCE_MS;
  let frame = 0;
  const attempt = () => {
    if (!land() && performance.now() < deadline) frame = requestAnimationFrame(attempt);
  };
  attempt();
  return () => cancelAnimationFrame(frame);
}

class Entrance {
  #landing: Landing | null = null;

  claim(landing: Landing) {
    if (this.#landing !== null) console.warn('FocusArea home claimed twice');
    this.#landing = landing;
    return () => {
      if (this.#landing === landing) this.#landing = null;
    };
  }

  enter() {
    return arrive(() => this.#landing?.() ?? false);
  }
}

const AreaEntrance = createContext<Entrance | null>(null);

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
  const parent = useContext(AreaEntrance);
  const [entrance] = useState(() => new Entrance());
  const [entries, setEntries] = useState(autoFocus && parent === null ? 1 : 0);
  const enter = useCallback(() => setEntries((count) => count + 1), []);
  const boxRef = useRef<HTMLDivElement>(null);
  const handle = useMemo(
    () => ({ focus: enter, hasFocus: () => boxRef.current!.contains(document.activeElement) }),
    [enter],
  );

  useImperativeHandle(ref, () => handle, [handle]);

  useEffect(() => {
    if (!autoFocus || parent === null) return undefined;
    return parent.claim(() => {
      enter();
      return true;
    });
  }, [autoFocus, parent, enter]);

  useEffect(() => (entries > 0 ? entrance.enter() : undefined), [entrance, entries]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (onDismiss === undefined || event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.key !== 'Escape' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    onDismiss();
  };

  return (
    <AreaEntrance.Provider value={entrance}>
      <div ref={boxRef} className="contents" onKeyDown={onKeyDown}>
        {children}
      </div>
    </AreaEntrance.Provider>
  );
}

/**
 * Makes `ref` the home of the enclosing FocusArea, focused on each entry; outside
 * any area it focuses on mount like `autoFocus`.
 */
export function useAutoFocus<T extends Focusable>(ref: RefObject<T | null>, onFocus?: (target: T) => void) {
  const area = useContext(AreaEntrance);
  const onFocusRef = useRef(onFocus);
  onFocusRef.current = onFocus;

  useEffect(() => {
    const land = () => {
      if (ref.current === null) return false;
      ref.current.focus();
      onFocusRef.current?.(ref.current);
      return true;
    };
    return area === null ? arrive(land) : area.claim(land);
  }, [area, ref]);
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
