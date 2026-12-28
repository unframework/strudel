import clsx from 'clsx';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useAutoFocus } from '../interaction/focusArea.tsx';
import { keyName } from '../useKeymap.ts';
import { useSnapshot } from '../useSnapshot.ts';
import { SearchTracker, type Search } from './searchTracker.ts';
import { usePendingIndicator } from './usePendingIndicator.ts';

export function Combobox<Hit extends { id: string }>({
  search,
  placeholder,
  emptyText,
  renderHit,
  onSelected,
  onPick,
  onAccept,
}: {
  search: Search<Hit>;
  placeholder: string;
  emptyText: (query: string) => string;
  renderHit: (hit: Hit) => ReactNode;
  onSelected: (id: string | undefined) => void;
  onPick: (hit: Hit) => void;
  onAccept: (hit: Hit) => void;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const activeRef = useRef<HTMLLIElement>(null);
  const [query, setQuery] = useState('');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [tracker] = useState(() => new SearchTracker<Hit>());
  const { results, pending, error } = useSnapshot(tracker);
  const [seenResults, setSeenResults] = useState(results);
  const showPending = usePendingIndicator(pending);

  if (results !== seenResults) {
    setSeenResults(results);
    if (pickedId !== null && !results?.hits.some((hit) => hit.id === pickedId)) setPickedId(null);
  }

  const hits = results?.hits ?? [];
  const active = hits.find((hit) => hit.id === pickedId) ?? hits[0];
  const optionId = (id: string) => `${listId}-${id}`;

  useEffect(() => {
    tracker.run(search, query);
    return () => tracker.cancel();
  }, [tracker, search, query]);

  useLayoutEffect(() => {
    onSelected(active?.id);
  }, [onSelected, active?.id]);

  useAutoFocus(inputRef, (input) => input.select());

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [active?.id]);

  const pick = (hit: Hit) => {
    setPickedId(hit.id);
    onPick(hit);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (move !== undefined && active !== undefined) {
      event.preventDefault();
      const position = hits.indexOf(active);
      setPickedId(hits[Math.max(0, Math.min(hits.length - 1, position + move))].id);
    } else if (keyName(event) === 'enter' && active !== undefined) {
      event.preventDefault();
      pick(active);
    }
  };

  return (
    <div className="focus-region flex h-1/3 shrink-0 flex-col border-b border-base-300">
      <div className="relative border-b border-base-300 bg-base-100">
        <input
          ref={inputRef}
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active === undefined ? undefined : optionId(active.id)}
          className="input input-sm w-full border-0 bg-transparent focus:outline-none"
          placeholder={placeholder}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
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
          error !== null && (
            <span
              role="img"
              aria-label={error}
              title={error}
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
        className="min-h-0 flex-1 overflow-y-auto py-1"
        onMouseDown={(event) => {
          event.preventDefault();
          if ((event.target as Element).closest('[role=option]') === null) inputRef.current!.focus();
        }}
      >
        {hits.map((hit) => (
          <li
            key={hit.id}
            id={optionId(hit.id)}
            role="option"
            aria-selected={hit === active}
            ref={hit === active ? activeRef : undefined}
            className={clsx(
              'flex cursor-default gap-2 px-2',
              hit === active ? 'bg-base-content/25' : 'hover:bg-base-300',
            )}
            onClick={() => pick(hit)}
            onDoubleClick={() => onAccept(hit)}
          >
            {renderHit(hit)}
          </li>
        ))}
        {results?.hits.length === 0 && <li className="px-2 text-secondary">{emptyText(results.query)}</li>}
      </ul>
    </div>
  );
}
