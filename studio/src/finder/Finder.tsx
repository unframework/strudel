import clsx from 'clsx';
import { useRef } from 'react';
import { CodeView } from '../editor/CodeView.tsx';
import { FocusArea, type FocusAreaHandle } from '../interaction/focusArea.tsx';
import { SubmitArea } from '../interaction/keyboard.tsx';
import { useDebouncedInput } from '../interaction/useDebouncedInput.ts';
import { useListSelector } from '../interaction/useListSelector.ts';
import { useAsync } from '../helpers/async.ts';
import { useLastAsyncValue } from '../helpers/useLastAsyncValue.ts';
import { usePendingIndicator } from '../helpers/usePendingIndicator.ts';
import { paneButtonClass } from '../pane/SidePane.tsx';
import type { LoadPattern } from '../patterns/loadPattern.ts';
import { Combobox, type Search } from './Combobox.tsx';
import type { PatternResult } from './patternSearch.ts';

function HighlightedName({ name, indices }: { name: string; indices: number[] }) {
  return [...name].map((char, i) => (
    <span key={i} className={clsx(indices.includes(i) && 'font-bold text-primary')}>
      {char}
    </span>
  ));
}

function PatternPreview({
  result,
  loadPattern,
  onHeaderPress,
  onLoad,
}: {
  result: PatternResult;
  loadPattern: LoadPattern;
  onHeaderPress: () => void;
  onLoad: () => void;
}) {
  const loading = useAsync(() => loadPattern(result.id), [loadPattern, result.id]);
  const [, error, pending] = loading;
  const pattern = useLastAsyncValue(loading);
  const showPending = usePendingIndicator(pending);

  return (
    <section aria-label={result.name} aria-busy={pending} className="focus-region flex min-h-0 flex-1 flex-col">
      <header
        className="flex items-center gap-2 border-b border-base-300 px-2"
        onMouseDown={(event) => {
          event.preventDefault();
          onHeaderPress();
        }}
      >
        <span className="flex-1 truncate">{result.name}</span>
        {showPending && <span className="animate-pulse text-secondary">loading…</span>}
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

export function Finder({
  search,
  loadPattern,
  loadedId,
  onLoad,
}: {
  search: Search<PatternResult>;
  loadPattern: LoadPattern;
  loadedId: string | undefined;
  onLoad: (id: string) => void;
}) {
  const queryRef = useRef<FocusAreaHandle>(null);
  const previewRef = useRef<FocusAreaHandle>(null);

  const { value: query, settling, inputProps } = useDebouncedInput('');

  const searching = useAsync(async () => ({ query, items: await search(query) }), [search, query]);
  const [, error, searchPending] = searching;
  const pending = settling || searchPending;

  const results = useLastAsyncValue(searching);
  const selector = useListSelector(results?.items);
  const { selected } = selector;

  return (
    <SubmitArea onSubmit={() => !pending && selected !== undefined && onLoad(selected.id)}>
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
            renderItem={(result) => (
              <>
                <span className="flex-1 truncate">
                  <HighlightedName name={result.name} indices={result.indices} />
                </span>
                {result.id === loadedId && <span className="text-secondary">active</span>}
              </>
            )}
            onNext={() => previewRef.current!.focus()}
          />
        </FocusArea>
        {selected !== undefined && (
          <FocusArea ref={previewRef} onDismiss={() => queryRef.current!.focus()}>
            <PatternPreview
              result={selected}
              loadPattern={loadPattern}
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
