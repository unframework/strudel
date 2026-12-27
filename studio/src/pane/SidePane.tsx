import type { ReactNode, Ref } from 'react';
import { keymapHandler } from '../useKeymap.ts';

export const paneButtonClass = 'btn btn-xs btn-ghost px-1 font-display text-xl font-normal uppercase';

export function SidePane({
  ref,
  label,
  onDismiss,
  children,
}: {
  ref?: Ref<HTMLElement>;
  label: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  return (
    <aside
      ref={ref}
      aria-label={label}
      tabIndex={-1}
      onKeyDown={keymapHandler({ escape: onDismiss })}
      className="relative flex w-2/5 flex-col border-l border-base-300 bg-base-100 outline-none after:pointer-events-none after:absolute after:inset-0 after:z-10 focus-within:after:border-2 focus-within:after:border-base-content"
    >
      {children}
    </aside>
  );
}
