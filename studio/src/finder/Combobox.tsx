import clsx from 'clsx';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useAutoFocus } from '../interaction/focusArea.tsx';
import { useKeyScope } from '../interaction/keyboard.tsx';
import type { DebouncedInput } from '../interaction/useDebouncedInput.ts';
import type { ListSelector } from '../interaction/useListSelector.ts';
import { usePendingIndicator } from '../helpers/usePendingIndicator.ts';

export type Search<Item> = (query: string) => Promise<readonly Item[]>;

export interface SearchResults<Item> {
  query: string;
  items: readonly Item[];
}

export function Combobox<Item extends { id: string }>({
  inputProps,
  results,
  error,
  pending,
  selector,
  placeholder,
  emptyText,
  renderItem,
  onNext,
}: {
  inputProps: DebouncedInput['inputProps'];
  results: SearchResults<Item> | undefined;
  error: Error | undefined;
  pending: boolean;
  selector: ListSelector<Item>;
  placeholder: string;
  emptyText: (query: string) => string;
  renderItem: (item: Item) => ReactNode;
  /** The user is done narrowing down and moves on with the selected item. */
  onNext: () => void;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<HTMLLIElement>(null);
  const showPending = usePendingIndicator(pending);
  const { selected } = selector;
  const optionId = (id: string) => `${listId}-${id}`;

  useAutoFocus(inputRef, (input) => input.select());

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selected?.id]);

  const onKeyDown = useKeyScope(
    pending || selected === undefined
      ? {}
      : { arrowdown: () => selector.step(1), arrowup: () => selector.step(-1), enter: onNext },
  );

  return (
    <div className="focus-region flex h-1/3 shrink-0 flex-col border-b border-base-300">
      <div className="relative border-b border-base-300 bg-base-100">
        <input
          ref={inputRef}
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={selected === undefined ? undefined : optionId(selected.id)}
          className="input input-sm w-full border-0 bg-transparent focus:outline-none"
          placeholder={placeholder}
          {...inputProps}
          onKeyDown={onKeyDown}
        />
        {showPending ? (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-2 flex animate-pulse items-center text-secondary"
          >
            …
          </span>
        ) : (
          error !== undefined && (
            <span
              role="img"
              aria-label={error.message}
              title={error.message}
              className="absolute inset-y-0 right-2 flex items-center font-bold text-error"
            >
              !
            </span>
          )
        )}
      </div>
      <ul
        id={listId}
        role="listbox"
        aria-busy={pending}
        className={clsx('min-h-0 flex-1 overflow-y-auto py-1', showPending && 'opacity-50')}
        onMouseDown={(event) => {
          event.preventDefault();
          if ((event.target as Element).closest('[role=option]') === null) inputRef.current!.focus();
        }}
      >
        {results?.items.map((item) => (
          <li
            key={item.id}
            id={optionId(item.id)}
            role="option"
            aria-selected={item === selected}
            ref={item === selected ? selectedRef : undefined}
            className={clsx(
              'flex cursor-default gap-2 px-2',
              item === selected ? 'bg-base-content/25' : 'hover:bg-base-300',
            )}
            onClick={() => {
              if (pending) return;
              selector.select(item.id);
              onNext();
            }}
          >
            {renderItem(item)}
          </li>
        ))}
        {results?.items.length === 0 && <li className="px-2 text-secondary">{emptyText(results.query)}</li>}
      </ul>
    </div>
  );
}
