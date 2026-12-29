import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';

export type Keymap = Readonly<Record<string, (() => void) | undefined>>;

type KeyEvent = Pick<
  KeyboardEvent,
  'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'key' | 'isComposing' | 'defaultPrevented' | 'preventDefault'
>;

function keyName(event: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'key'>) {
  const mods = [event.ctrlKey || event.metaKey ? 'Mod' : '', event.altKey ? 'Alt' : '', event.shiftKey ? 'Shift' : ''];
  return [...mods.filter(Boolean), event.key.toLowerCase()].join('-');
}

function handleKey(keymap: Keymap, event: KeyEvent) {
  if (event.defaultPrevented || event.isComposing) return;
  const command = keymap[keyName(event)];
  if (command === undefined) return;
  event.preventDefault();
  command();
}

/** An `onKeyDown` that runs `keymap` on keys nothing deeper has handled. */
export function useKeyScope(keymap: Keymap) {
  return (event: ReactKeyboardEvent) => handleKey(keymap, event.nativeEvent);
}

/** Runs `keymap` on keys that reach the window unhandled. */
export function useWindowKeymap(keymap: Keymap) {
  const keymapRef = useRef(keymap);
  keymapRef.current = keymap;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => handleKey(keymapRef.current, event);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

/** Placed by an activity around its own content: Mod-Enter inside calls `onSubmit`. */
export function SubmitArea({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) {
  const onKeyDown = useKeyScope({ 'Mod-enter': onSubmit });

  return (
    <div className="contents" onKeyDown={onKeyDown}>
      {children}
    </div>
  );
}
