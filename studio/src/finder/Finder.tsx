import clsx from 'clsx';
import { useRef, useState } from 'react';
import { CodeView } from '../editor/CodeView.tsx';
import { FocusArea, type FocusAreaHandle } from '../interaction/focusArea.tsx';
import { SubmitArea } from '../interaction/keyAreas.tsx';
import { paneButtonClass } from '../pane/SidePane.tsx';
import type { StoredPattern } from '../patterns/patternStore.ts';
import { Combobox } from './Combobox.tsx';
import type { PatternHit } from './patternSearch.ts';
import type { Search } from './searchTracker.ts';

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
  loadedId: string;
  onLoad: (id: string) => void;
}) {
  const queryRef = useRef<FocusAreaHandle>(null);
  const previewRef = useRef<FocusAreaHandle>(null);
  const [selectedId, setSelectedId] = useState<string>();

  return (
    <SubmitArea onSubmit={() => selectedId !== undefined && onLoad(selectedId)}>
      <div className="flex h-full flex-col">
        <FocusArea ref={queryRef} autoFocus>
          <Combobox
            search={search}
            placeholder="find pattern"
            emptyText={(query) => (query === '' ? 'no patterns yet' : 'no patterns match')}
            renderHit={(hit) => (
              <>
                <span className="flex-1 truncate">
                  <HighlightedName name={hit.name} indices={hit.indices} />
                </span>
                {hit.id === loadedId && <span className="text-secondary">active</span>}
              </>
            )}
            onSelected={setSelectedId}
            onPick={() => previewRef.current!.focus()}
            onAccept={(hit) => onLoad(hit.id)}
          />
        </FocusArea>
        {selectedId !== undefined && (
          <FocusArea ref={previewRef} onDismiss={() => queryRef.current!.focus()}>
            <PatternPreview
              pattern={patterns.find((pattern) => pattern.id === selectedId)}
              onHeaderPress={() => previewRef.current!.focus()}
              onLoad={() => onLoad(selectedId)}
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
