import { useEffect, useState, type ChangeEvent } from 'react';

export interface DebouncedInput {
  inputProps: { value: string; onChange: (event: ChangeEvent<HTMLInputElement>) => void };
  /** The settled value: follows the typed one once typing pauses for `delayMs`. */
  value: string;
  /** Typed text differs from the settled value, i.e. the user is mid-change. */
  settling: boolean;
}

/**
 * A text input whose outgoing value is debounced. The typed text stays instant; only
 * `value` lags, and typing back to it ends the settling at once.
 */
export function useDebouncedInput(initialValue: string, delayMs = 150): DebouncedInput {
  const [typed, setTyped] = useState(initialValue);
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    if (typed === value) return;
    const timer = setTimeout(() => setValue(typed), delayMs);
    return () => clearTimeout(timer);
  }, [typed, value, delayMs]);

  return {
    inputProps: { value: typed, onChange: (event) => setTyped(event.target.value) },
    value,
    settling: typed !== value,
  };
}
