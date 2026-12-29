import clsx from 'clsx';
import { useCallback, useRef } from 'react';
import { CodeView } from '../editor/CodeView.tsx';
import { FocusArea, type FocusAreaHandle } from '../interaction/focusArea.tsx';
import { SubmitArea } from '../interaction/keyboard.tsx';
import { useDebouncedInput } from '../interaction/useDebouncedInput.ts';
import { useListSelector } from '../interaction/useListSelector.ts';
import { useAsync, useDebouncedAsync } from '../helpers/async.ts';
import { DateTimeText } from '../helpers/DateTimeText.tsx';
import { matchName } from '../helpers/matchName.ts';
import { useLastAsyncValue } from '../helpers/useLastAsyncValue.ts';
import { paneButtonClass } from '../pane/SidePane.tsx';
import type { PatternSummary } from '../patterns/patternStore.ts';
import { usePatternStore } from '../patterns/PatternStoreProvider.tsx';
import { Combobox } from './Combobox.tsx';

interface PatternResult extends PatternSummary {
  /** Name characters matching the query, for highlighting. */
  indices: number[];
}

function HighlightedName({ name, indices }: { name: string; indices: number[] }) {
  return [...name].map((char, i) => (
    <span key={i} className={clsx(indices.includes(i) && 'font-bold text-primary')}>
      {char}
    </span>
  ));
}

function PatternPreview({
  result,
  onHeaderPress,
  onLoad,
}: {
  result: PatternResult;
  onHeaderPress: () => void;
  onLoad: () => void;
}) {
  const store = usePatternStore();
  const rawLoading = useAsync(() => store.get(result.id), [store, result.id]);
  const loading = useDebouncedAsync(rawLoading);
  const [, error, pending] = loading;
  const pattern = useLastAsyncValue(loading);

  return (
    <section
      aria-label={result.name || 'untitled'}
      aria-busy={pending}
      className="focus-region flex min-h-0 flex-1 flex-col"
    >
      <header
        className="flex items-center gap-2 border-b border-base-300 px-2"
        onMouseDown={(event) => {
          event.preventDefault();
          onHeaderPress();
        }}
      >
        <span className="flex-1 truncate">{result.name || '[untitled]'}</span>
        {pending && <span className="animate-pulse text-secondary">loading…</span>}
        <DateTimeText time={result.editedAt} className="shrink-0 text-base-content/60" />
        <button className={paneButtonClass} onClick={onLoad}>
          [load]
        </button>
      </header>
      {error !== undefined && <p className="px-2 text-xs text-error">could not load: {error.message}</p>}
      <div className={clsx('min-h-0 flex-1', (pending || error !== undefined) && 'opacity-50')}>
        {pattern !== undefined && <CodeView code={pattern.code} />}
      </div>
    </section>
  );
}

export function Finder({ loadedId, onLoad }: { loadedId: string | undefined; onLoad: (id: string) => void }) {
  const queryRef = useRef<FocusAreaHandle>(null);
  const previewRef = useRef<FocusAreaHandle>(null);

  const { value: query, inputProps } = useDebouncedInput('');

  const store = usePatternStore();
  const rawSearching = useAsync(async () => {
    const patterns = await store.search(query);
    const items = patterns.map((pattern): PatternResult => ({
      ...pattern,
      indices: matchName(query, pattern.name)?.indices ?? [],
    }));
    return { query, items };
  }, [store, query]);
  const searching = useDebouncedAsync(rawSearching);
  const [, error, pending] = searching;

  const renderResult = useCallback(
    (result: PatternResult) => (
      <>
        <span className="flex-1 truncate">
          {result.name === '' ? '[untitled]' : <HighlightedName name={result.name} indices={result.indices} />}
        </span>
        {result.id === loadedId && <span className="text-secondary">active</span>}
        <DateTimeText time={result.editedAt} className="shrink-0 text-base-content/60" />
      </>
    ),
    [loadedId],
  );

  const results = useLastAsyncValue(searching);
  const selector = useListSelector(results?.items);
  const { selected } = selector;

  return (
    <SubmitArea onSubmit={() => selected !== undefined && onLoad(selected.id)}>
      <div className="flex h-full flex-col">
        <FocusArea ref={queryRef} autoFocus>
          <Combobox
            inputProps={inputProps}
            results={results}
            error={error}
            pending={pending}
            selector={selector}
            placeholder="find pattern"
            emptyText={(query) => (query === '' ? 'no patterns yet' : 'no patterns match')}
            renderItem={renderResult}
            onNext={() => previewRef.current!.focus()}
          />
        </FocusArea>
        {selected !== undefined && (
          <FocusArea ref={previewRef} onDismiss={() => queryRef.current!.focus()}>
            <PatternPreview
              result={selected}
              onHeaderPress={() => previewRef.current!.focus()}
              onLoad={() => onLoad(selected.id)}
            />
          </FocusArea>
        )}
      </div>
    </SubmitArea>
  );
}
