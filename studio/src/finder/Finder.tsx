import clsx from 'clsx';
import { useEffect, useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { CodeView } from '../editor/CodeView.tsx';
import type { Focusable } from '../editor/focusable.ts';
import type { StoredPattern } from '../patterns/patternStore.ts';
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
  stageId,
  locked,
  onOpen,
  ref,
}: {
  patterns: readonly StoredPattern[];
  stageId: string;
  locked: boolean;
  onOpen: (id: string) => void;
  ref?: Ref<Focusable>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<HTMLLIElement>(null);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useImperativeHandle(ref, () => ({ focus: () => inputRef.current!.select() }), []);

  const results = rankByName(query, patterns);
  const position = Math.max(0, Math.min(selectedIndex, results.length - 1));
  const selected = results[position];

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selected?.item.id]);

  const open = (id: string) => {
    if (!locked) onOpen(id);
  };

  const onInputKeyDown = (event: KeyboardEvent) => {
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (move !== undefined) {
      event.preventDefault();
      setSelectedIndex(Math.max(0, Math.min(results.length - 1, position + move)));
    } else if (event.key === 'Enter' && selected !== undefined) {
      event.preventDefault();
      open(selected.item.id);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <input
        ref={inputRef}
        className="input input-sm w-full border-x-0 border-t-0 border-base-300 bg-base-100 focus:outline-none"
        placeholder="find pattern"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setSelectedIndex(0);
        }}
        onKeyDown={onInputKeyDown}
      />
      <ul className="max-h-1/3 shrink-0 overflow-y-auto border-b border-base-300 py-1">
        {results.map(({ item, match }, i) => (
          <li
            key={item.id}
            ref={i === position ? selectedRef : undefined}
            className={clsx('flex cursor-default gap-2 px-2', i === position && 'bg-base-300')}
            onClick={() => setSelectedIndex(i)}
            onDoubleClick={() => open(item.id)}
          >
            <span className="flex-1 truncate">
              <HighlightedName name={item.name} indices={match.indices} />
            </span>
            {item.id === stageId && <span className="text-secondary">stage</span>}
          </li>
        ))}
        {results.length === 0 && <li className="px-2 text-secondary">no patterns match</li>}
      </ul>
      <div className="min-h-0 flex-1">{selected !== undefined && <CodeView code={selected.item.code} />}</div>
      <footer
        className={clsx(
          'border-t border-base-300 bg-base-200 px-2 text-xs',
          locked ? 'text-warning' : 'text-secondary',
        )}
      >
        {locked ? 'stop to switch the stage' : 'enter: open as stage'}
      </footer>
    </div>
  );
}
