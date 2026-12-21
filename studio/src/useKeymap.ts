import { useEffect, useRef } from 'react';

export type Keymap = Record<string, () => void>;

function keyName(event: KeyboardEvent) {
  const mods = [event.ctrlKey || event.metaKey ? 'Mod' : '', event.altKey ? 'Alt' : '', event.shiftKey ? 'Shift' : ''];
  return [...mods.filter(Boolean), event.key.toLowerCase()].join('-');
}

export function useKeymap(keymap: Keymap) {
  const keymapRef = useRef(keymap);
  keymapRef.current = keymap;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const command = keymapRef.current[keyName(event)];
      if (command === undefined) return;
      event.preventDefault();
      event.stopPropagation();
      command();
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, []);
}
