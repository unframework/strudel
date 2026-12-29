import clsx from 'clsx';
import { memo, useCallback, useEffect, useId, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import { useAutoFocus } from '../interaction/focusArea.tsx';
import { useKeyScope } from '../interaction/keyboard.tsx';
import type { DebouncedInput } from '../interaction/useDebouncedInput.ts';
import type { ListSelector } from '../interaction/useListSelector.ts';

export type Search<Item> = (query: string) => Promise<readonly Item[]>;

export interface SearchResults<Item> {
  query: string;
  items: readonly Item[];
}

interface OptionProps<Item> {
  item: Item;
  id: string;
  selected: boolean;
  selectedRef: Ref<HTMLLIElement> | undefined;
  renderItem: (item: Item) => ReactNode;
  onPick: (item: Item) => void;
}

function Option<Item>({ item, id, selected, selectedRef, renderItem, onPick }: OptionProps<Item>) {
  return (
    <li
      id={id}
      role="option"
      aria-selected={selected}
      ref={selectedRef}
      className={clsx('flex cursor-default gap-2 px-2', selected ? 'bg-base-content/25' : 'hover:bg-base-300')}
      onClick={() => onPick(item)}
    >
      {renderItem(item)}
    </li>
  );
}

const MemoOption = memo(Option) as typeof Option;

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
  /** Rows re-render only when this changes identity, so keep it stable. */
  renderItem: (item: Item) => ReactNode;
  /** The user is done narrowing down and moves on with the selected item. */
  onNext: () => void;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<HTMLLIElement>(null);
  const { selected } = selector;
  const optionId = (id: string) => `${listId}-${id}`;

  useAutoFocus(inputRef, (input) => input.select());

  const latestRef = useRef({ selector, onNext });
  useLayoutEffect(() => {
    latestRef.current = { selector, onNext };
  });
  const onPick = useCallback((item: Item) => {
    latestRef.current.selector.select(item.id);
    latestRef.current.onNext();
  }, []);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selected?.id]);

  const onKeyDown = useKeyScope(
    selected === undefined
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
        {pending ? (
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
        tabIndex={-1}
        aria-busy={pending}
        className={clsx('min-h-0 flex-1 overflow-y-auto py-1', pending && 'opacity-50')}
        onMouseDown={(event) => {
          event.preventDefault();
          if ((event.target as Element).closest('[role=option]') === null) inputRef.current!.focus();
        }}
      >
        {results?.items.map((item) => (
          <MemoOption
            key={item.id}
            item={item}
            id={optionId(item.id)}
            selected={item === selected}
            selectedRef={item === selected ? selectedRef : undefined}
            renderItem={renderItem}
            onPick={onPick}
          />
        ))}
        {results?.items.length === 0 && <li className="px-2 text-secondary">{emptyText(results.query)}</li>}
      </ul>
    </div>
  );
}
