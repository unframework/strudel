import { useEffect, useRef } from 'react';

export type Keymap = Record<string, () => void>;

type KeyEvent = Pick<
  KeyboardEvent,
  'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'key' | 'defaultPrevented' | 'preventDefault'
>;

export function keyName(event: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'key'>) {
  const mods = [event.ctrlKey || event.metaKey ? 'Mod' : '', event.altKey ? 'Alt' : '', event.shiftKey ? 'Shift' : ''];
  return [...mods.filter(Boolean), event.key.toLowerCase()].join('-');
}

export function keymapHandler(keymap: Keymap) {
  return (event: KeyEvent) => {
    if (event.defaultPrevented) return;
    const command = keymap[keyName(event)];
    if (command === undefined) return;
    event.preventDefault();
    command();
  };
}

export function useKeymap(keymap: Keymap) {
  const keymapRef = useRef(keymap);
  keymapRef.current = keymap;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => keymapHandler(keymapRef.current)(event);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
