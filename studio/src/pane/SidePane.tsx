import clsx from 'clsx';
import type { ReactNode, Ref } from 'react';
import { DismissArea } from '../interaction/keyAreas.tsx';

export const paneButtonClass = 'btn btn-xs btn-ghost px-1 font-display text-xl font-normal uppercase';

export function SidePane({
  ref,
  className,
  label,
  onDismiss,
  children,
}: {
  ref?: Ref<HTMLElement>;
  className?: string;
  label: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  return (
    <DismissArea onDismiss={onDismiss}>
      <aside
        ref={ref}
        aria-label={label}
        tabIndex={-1}
        className={clsx(
          'relative flex flex-col bg-base-100 outline-none after:pointer-events-none after:absolute after:inset-0 after:z-10 focus-within:after:border-2 focus-within:after:border-base-content',
          className,
        )}
      >
        {children}
      </aside>
    </DismissArea>
  );
}
