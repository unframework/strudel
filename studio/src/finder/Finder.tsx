import clsx from 'clsx';
import { useRef, useState } from 'react';
import { CodeView } from '../editor/CodeView.tsx';
import { FocusArea, type FocusAreaHandle } from '../interaction/focusArea.tsx';
import { SubmitArea } from '../interaction/keyboard.tsx';
import { useListSelector } from '../interaction/useListSelector.ts';
import { useAsync } from '../helpers/async.ts';
import { useLastAsyncValue } from '../helpers/useLastAsyncValue.ts';
import { paneButtonClass } from '../pane/SidePane.tsx';
import type { StoredPattern } from '../patterns/patternStore.ts';
import { Combobox, type Search } from './Combobox.tsx';
import type { PatternHit } from './patternSearch.ts';

function HighlightedName({ name, indices }: { name: string; indices: number[] }) {
  return [...name].map((char, i) => (
    <span key={i} className={clsx(indices.includes(i) && 'font-bold text-primary')}>
      {char}
    </span>
  ));
}

function PatternPreview({
  pattern,
  onHeaderPress,
  onLoad,
}: {
  pattern: StoredPattern | undefined;
  onHeaderPress: () => void;
  onLoad: () => void;
}) {
  if (pattern === undefined) return <p className="focus-region px-2 text-secondary">pattern no longer exists</p>;

  return (
    <section aria-label={pattern.name} className="focus-region flex min-h-0 flex-1 flex-col">
      <header
        className="flex items-center gap-2 border-b border-base-300 px-2"
        onMouseDown={(event) => {
          event.preventDefault();
          onHeaderPress();
        }}
      >
        <span className="flex-1 truncate">{pattern.name}</span>
        <button className={paneButtonClass} onClick={onLoad}>
          [load]
        </button>
      </header>
      <div className="min-h-0 flex-1">
        <CodeView code={pattern.code} />
      </div>
    </section>
  );
}

export function Finder({
  search,
  patterns,
  loadedId,
  onLoad,
}: {
  search: Search<PatternHit>;
  patterns: readonly StoredPattern[];
  loadedId: string | undefined;
  onLoad: (id: string) => void;
}) {
  const queryRef = useRef<FocusAreaHandle>(null);
  const previewRef = useRef<FocusAreaHandle>(null);
  const [query, setQuery] = useState('');
  const searching = useAsync(async () => ({ query, items: await search(query) }), [search, query]);
  const [, error, pending] = searching;
  const results = useLastAsyncValue(searching);
  const selector = useListSelector(results?.items);
  const { selected } = selector;

  return (
    <SubmitArea onSubmit={() => selected !== undefined && onLoad(selected.id)}>
      <div className="flex h-full flex-col">
        <FocusArea ref={queryRef} autoFocus>
          <Combobox
            query={query}
            onQueryChange={setQuery}
            results={results}
            error={error}
            pending={pending}
            selector={selector}
            placeholder="find pattern"
            emptyText={(query) => (query === '' ? 'no patterns yet' : 'no patterns match')}
            renderItem={(hit) => (
              <>
                <span className="flex-1 truncate">
                  <HighlightedName name={hit.name} indices={hit.indices} />
                </span>
                {hit.id === loadedId && <span className="text-secondary">active</span>}
              </>
            )}
            onNext={() => previewRef.current!.focus()}
          />
        </FocusArea>
        {selected !== undefined && (
          <FocusArea ref={previewRef} onDismiss={() => queryRef.current!.focus()}>
            <PatternPreview
              pattern={patterns.find((pattern) => pattern.id === selected.id)}
              onHeaderPress={() => previewRef.current!.focus()}
              onLoad={() => onLoad(selected.id)}
            />
          </FocusArea>
        )}
        <footer className="mt-auto border-t border-base-300 bg-base-200 px-2 text-xs text-secondary">
          enter: view code · mod-enter: load
        </footer>
      </div>
    </SubmitArea>
  );
}
