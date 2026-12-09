import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';

export function ChipPopover({ label, title, children }) {
  return (
    <Popover>
      <PopoverButton
        title={title}
        className="flex items-center gap-1.5 shrink-0 whitespace-nowrap px-2 h-6 rounded-sm text-sm font-medium text-foreground hover:bg-background focus:outline-none"
      >
        {label}
      </PopoverButton>
      <PopoverPanel
        anchor={{ to: 'bottom end', gap: 6 }}
        className="z-[200] flex flex-col gap-2 w-64 p-3 text-sm text-foreground bg-background border border-muted rounded-md shadow-lg"
      >
        {children}
      </PopoverPanel>
    </Popover>
  );
}

export function PopoverRow({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="opacity-60">{label}</span>
      {children}
    </div>
  );
}

export function PopoverAction({ children, ...props }) {
  return (
    <button
      type="button"
      className="px-2 py-1 border border-muted rounded-sm hover:bg-lineHighlight disabled:opacity-40 disabled:hover:bg-transparent"
      {...props}
    >
      {children}
    </button>
  );
}
