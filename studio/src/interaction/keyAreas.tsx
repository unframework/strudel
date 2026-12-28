import type { KeyboardEvent, ReactNode } from 'react';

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
