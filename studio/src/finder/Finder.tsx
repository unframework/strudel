import clsx from 'clsx';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { CodeView } from '../editor/CodeView.tsx';
import { FocusArea, useAutoFocus, type FocusAreaHandle } from '../interaction/focusArea.tsx';
import { SubmitArea } from '../interaction/keyAreas.tsx';
import { paneButtonClass } from '../pane/SidePane.tsx';
import type { StoredPattern } from '../patterns/patternStore.ts';
import { keyName } from '../useKeymap.ts';
import { rankByName, type NameMatch } from './matchName.ts';

function HighlightedName({ name, indices }: { name: string; indices: number[] }) {
  return [...name].map((char, i) => (
    <span key={i} className={clsx(indices.includes(i) && 'font-bold text-primary')}>
      {char}
    </span>
  ));
}

interface Result {
  item: StoredPattern;
  match: NameMatch;
}

function PatternCombobox({
  query,
  results,
  selected,
  loadedId,
  emptyText,
  onQueryChange,
  onSelect,
  onLoad,
}: {
  query: string;
  results: Result[];
  selected: Result | undefined;
  loadedId: string;
  emptyText: string;
  onQueryChange: (query: string) => void;
  onSelect: (id: string, pick: boolean) => void;
  onLoad: (id: string) => void;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<HTMLLIElement>(null);
  const position = selected === undefined ? -1 : results.indexOf(selected);
  const optionId = (id: string) => `${listId}-${id}`;

  useAutoFocus(inputRef, (input) => input.select());

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selected?.item.id]);

  const onKeyDown = (event: KeyboardEvent) => {
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (move !== undefined && selected !== undefined) {
      event.preventDefault();
      onSelect(results[Math.max(0, Math.min(results.length - 1, position + move))].item.id, false);
    } else if (keyName(event) === 'enter' && selected !== undefined) {
      event.preventDefault();
      onSelect(selected.item.id, true);
    }
  };

  return (
    <div className="focus-region flex h-1/3 shrink-0 flex-col border-b border-base-300">
      <input
        ref={inputRef}
        role="combobox"
        aria-expanded
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={selected === undefined ? undefined : optionId(selected.item.id)}
        className="input input-sm w-full border-x-0 border-t-0 border-base-300 bg-base-100 focus:outline-none"
        placeholder="find pattern"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <ul
        id={listId}
        role="listbox"
        className="min-h-0 flex-1 overflow-y-auto py-1"
        onMouseDown={(event) => {
          event.preventDefault();
          if ((event.target as Element).closest('[role=option]') === null) inputRef.current!.focus();
        }}
      >
        {results.map(({ item, match }) => (
          <li
            key={item.id}
            id={optionId(item.id)}
            role="option"
            aria-selected={item === selected?.item}
            ref={item === selected?.item ? selectedRef : undefined}
            className={clsx(
              'flex cursor-default gap-2 px-2',
              item === selected?.item ? 'bg-base-content/25' : 'hover:bg-base-300',
            )}
            onClick={() => onSelect(item.id, true)}
            onDoubleClick={() => onLoad(item.id)}
          >
            <span className="flex-1 truncate">
              <HighlightedName name={item.name} indices={match.indices} />
            </span>
            {item.id === loadedId && <span className="text-secondary">active</span>}
          </li>
        ))}
        {results.length === 0 && <li className="px-2 text-secondary">{emptyText}</li>}
      </ul>
    </div>
  );
}

export function Finder({
  patterns,
  loadedId,
  onLoad,
}: {
  patterns: readonly StoredPattern[];
  loadedId: string;
  onLoad: (id: string) => void;
}) {
  const queryRef = useRef<FocusAreaHandle>(null);
  const previewRef = useRef<FocusAreaHandle>(null);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const results = rankByName(query, patterns);
  const selected = results.find(({ item }) => item.id === selectedId) ?? results[0];

  const submit = () => {
    if (selected !== undefined) onLoad(selected.item.id);
  };

  return (
    <SubmitArea onSubmit={submit}>
      <div className="flex h-full flex-col">
        <FocusArea ref={queryRef} autoFocus>
          <PatternCombobox
            query={query}
            results={results}
            selected={selected}
            loadedId={loadedId}
            emptyText={patterns.length === 0 ? 'no patterns yet' : 'no patterns match'}
            onQueryChange={(next) => {
              setQuery(next);
              setSelectedId(null);
            }}
            onSelect={(id, pick) => {
              setSelectedId(id);
              if (pick) previewRef.current!.focus();
            }}
            onLoad={onLoad}
          />
        </FocusArea>
        {selected !== undefined && (
          <FocusArea ref={previewRef} onDismiss={() => queryRef.current!.focus()}>
            <section aria-label={selected.item.name} className="focus-region flex min-h-0 flex-1 flex-col">
              <header
                className="flex items-center gap-2 border-b border-base-300 px-2"
                onMouseDown={(event) => {
                  event.preventDefault();
                  previewRef.current!.focus();
                }}
              >
                <span className="flex-1 truncate">{selected.item.name}</span>
                <button className={paneButtonClass} onClick={() => onLoad(selected.item.id)}>
                  [load]
                </button>
              </header>
              <div className="min-h-0 flex-1">
                <CodeView code={selected.item.code} />
              </div>
            </section>
          </FocusArea>
        )}
        <footer className="mt-auto border-t border-base-300 bg-base-200 px-2 text-xs text-secondary">
          enter: view code · mod-enter: load
        </footer>
      </div>
    </SubmitArea>
  );
}
