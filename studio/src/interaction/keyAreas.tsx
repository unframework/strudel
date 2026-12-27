import type { KeyboardEvent, ReactNode } from 'react';

/**
 * Placed by a parent around content it can step back out of: Esc inside calls
 * `onDismiss`, unless something deeper already handled it.
 */
export function DismissArea({ onDismiss, children }: { onDismiss: () => void; children: ReactNode }) {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.key !== 'Escape' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    onDismiss();
  };

  return (
    <div className="contents" onKeyDown={onKeyDown}>
      {children}
    </div>
  );
}

/**
 * Placed by an activity around its own content: Mod-Enter inside calls `onSubmit`,
 * unless something deeper already handled it.
 */
export function SubmitArea({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    event.preventDefault();
    onSubmit();
  };

  return (
    <div className="contents" onKeyDown={onKeyDown}>
      {children}
    </div>
  );
}
