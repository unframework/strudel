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
        className={clsx('flex flex-col bg-base-100 outline-none', className)}
      >
        {children}
      </aside>
    </DismissArea>
  );
}
