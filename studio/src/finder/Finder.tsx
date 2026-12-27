import clsx from 'clsx';
import { flushSync } from 'react-dom';
import { useEffect, useId, useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { CodeView } from '../editor/CodeView.tsx';
import type { Focusable } from '../editor/focusable.ts';
import { DismissArea, SubmitArea } from '../interaction/keyAreas.tsx';
import { paneButtonClass } from '../pane/SidePane.tsx';
import type { StoredPattern } from '../patterns/patternStore.ts';
import { keyName } from '../useKeymap.ts';
import { rankByName } from './matchName.ts';

function HighlightedName({ name, indices }: { name: string; indices: number[] }) {
  return [...name].map((char, i) => (
    <span key={i} className={clsx(indices.includes(i) && 'font-bold text-primary')}>
      {char}
    </span>
  ));
}

export function Finder({
  patterns,
  loadedId,
  onLoad,
  ref,
}: {
  patterns: readonly StoredPattern[];
  loadedId: string;
  onLoad: (id: string) => void;
  ref?: Ref<Focusable>;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<HTMLLIElement>(null);
  const codeRef = useRef<Focusable>(null);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useImperativeHandle(ref, () => ({ focus: () => inputRef.current!.select() }), []);

  const results = rankByName(query, patterns);
  const selected = results.find(({ item }) => item.id === selectedId) ?? results[0];
  const position = selected === undefined ? -1 : results.indexOf(selected);
  const optionId = (id: string) => `${listId}-${id}`;

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selected?.item.id]);

  const onInputKeyDown = (event: KeyboardEvent) => {
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (move !== undefined && selected !== undefined) {
      event.preventDefault();
      setSelectedId(results[Math.max(0, Math.min(results.length - 1, position + move))].item.id);
    } else if (keyName(event) === 'enter' && selected !== undefined) {
      event.preventDefault();
      codeRef.current!.focus();
    }
  };

  const submit = () => {
    if (selected !== undefined) onLoad(selected.item.id);
  };

  return (
    <SubmitArea onSubmit={submit}>
      <div className="flex h-full flex-col">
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
            onChange={(event) => {
              setQuery(event.target.value);
              setSelectedId(null);
            }}
            onKeyDown={onInputKeyDown}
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
                onClick={() => {
                  flushSync(() => setSelectedId(item.id));
                  codeRef.current!.focus();
                }}
                onDoubleClick={() => onLoad(item.id)}
              >
                <span className="flex-1 truncate">
                  <HighlightedName name={item.name} indices={match.indices} />
                </span>
                {item.id === loadedId && <span className="text-secondary">active</span>}
              </li>
            ))}
            {results.length === 0 && (
              <li className="px-2 text-secondary">{patterns.length === 0 ? 'no patterns yet' : 'no patterns match'}</li>
            )}
          </ul>
        </div>
        {selected !== undefined && (
          <DismissArea onDismiss={() => inputRef.current!.focus()}>
            <section aria-label={selected.item.name} className="focus-region flex min-h-0 flex-1 flex-col">
              <header
                className="flex items-center gap-2 border-b border-base-300 px-2"
                onMouseDown={(event) => {
                  event.preventDefault();
                  codeRef.current!.focus();
                }}
              >
                <span className="flex-1 truncate">{selected.item.name}</span>
                <button className={paneButtonClass} onClick={() => onLoad(selected.item.id)}>
                  [load]
                </button>
              </header>
              <div className="min-h-0 flex-1">
                <CodeView ref={codeRef} code={selected.item.code} />
              </div>
            </section>
          </DismissArea>
        )}
        <footer className="mt-auto border-t border-base-300 bg-base-200 px-2 text-xs text-secondary">
          enter: view code · mod-enter: load
        </footer>
      </div>
    </SubmitArea>
  );
}
