import clsx from 'clsx';
import { useState, type Ref } from 'react';
import { useKeyScope } from '../interaction/keyboard.tsx';

/** A text field that only applies while checked, keeping its text either way. */
export function ToggledTextField({
  ref,
  label,
  textLabel,
  placeholder,
  enabled,
  text,
  onEnabledChange,
  onTextChange,
  onDone,
}: {
  /** The checkbox, as the field's first control. */
  ref?: Ref<HTMLInputElement>;
  label: string;
  textLabel: string;
  placeholder: string;
  enabled: boolean;
  text: string;
  onEnabledChange: (enabled: boolean) => void;
  onTextChange: (text: string) => void;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(text);

  const commit = () => {
    const next = draft.trim();
    setDraft(next);
    onTextChange(next);
  };
  const handleKeyDown = useKeyScope({
    enter: commit,
    'Mod-enter': () => {
      commit();
      onDone();
    },
    escape: draft === text ? undefined : () => setDraft(text),
  });

  return (
    <>
      <label className="label">
        <input
          ref={ref}
          type="checkbox"
          className="checkbox checkbox-xs"
          checked={enabled}
          onChange={(event) => onEnabledChange(event.target.checked)}
        />
        {label}
      </label>
      <input
        className={clsx('input input-xs w-full', !enabled && 'opacity-50')}
        aria-label={textLabel}
        placeholder={placeholder}
        spellCheck={false}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={handleKeyDown}
      />
    </>
  );
}
