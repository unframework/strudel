import clsx from 'clsx';
import type { ReactNode, Ref } from 'react';
import { FocusArea, type FocusAreaHandle } from '../interaction/focusArea.tsx';

export const paneButtonClass = 'btn btn-xs btn-ghost px-1 font-display text-xl font-normal uppercase';

export function SidePane({
  ref,
  className,
  label,
  onDismiss,
  children,
}: {
  ref?: Ref<FocusAreaHandle>;
  className?: string;
  label: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  return (
    <FocusArea ref={ref} onDismiss={onDismiss}>
      <aside aria-label={label} tabIndex={-1} className={clsx('flex flex-col bg-base-100 outline-none', className)}>
        {children}
      </aside>
    </FocusArea>
  );
}
