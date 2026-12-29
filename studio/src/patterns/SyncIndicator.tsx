import { FloatingFocusManager, FloatingPortal } from '@floating-ui/react';
import clsx from 'clsx';
import { DateTimeText } from '../helpers/DateTimeText.tsx';
import { usePendingIndicator } from '../helpers/usePendingIndicator.ts';
import { useSnapshot } from '../helpers/useSnapshot.ts';
import { popoverSurfaceClass, usePopover } from '../interaction/popover.ts';
import { paneButtonClass } from '../pane/SidePane.tsx';
import type { SyncSnapshot } from './patternSync.ts';
import { usePatternSync } from './PatternSyncProvider.tsx';

function getStatusStyle(snapshot: SyncSnapshot, showRunning: boolean) {
  const { configured, online, error, unsyncedCount } = snapshot;
  if (!configured) return { mark: '✗', className: 'text-error' };
  if (!online) return { mark: '○', className: 'text-warning' };
  if (showRunning) return { mark: '↻', className: 'animate-pulse' };
  if (error !== null) return { mark: '✗', className: 'text-error' };
  if (unsyncedCount === undefined) return { mark: '…', className: 'text-base-content/40' };
  if (unsyncedCount > 0) return { mark: '•', className: 'text-warning' };
  return { mark: '✓', className: 'text-base-content/60' };
}

export function SyncIndicator() {
  const sync = usePatternSync();
  const snapshot = useSnapshot(sync);
  const status = getStatusStyle(snapshot, usePendingIndicator(snapshot.running));
  const details = usePopover('bottom-end');

  return (
    <>
      <button
        {...details.triggerProps()}
        className="btn btn-ghost btn-xs px-1 text-xs font-normal text-base-content/60"
        aria-label="sync status"
      >
        sync: <span className={clsx('inline-block w-[1ch]', status.className)}>{status.mark}</span>
      </button>
      {details.isOpen && (
        <FloatingPortal>
          <FloatingFocusManager context={details.context} modal={false} initialFocus={-1}>
            <div {...details.surfaceProps()} className={clsx(popoverSurfaceClass, 'flex w-64 flex-col gap-1 text-xs')}>
              <SyncDetails snapshot={snapshot} onSync={sync.request} />
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  );
}

function SyncDetails({ snapshot, onSync }: { snapshot: SyncSnapshot; onSync: () => void }) {
  const { configured, online, running, unsyncedCount, lastSyncedAt, error } = snapshot;

  return (
    <>
      <p className="text-secondary">
        last synced: {lastSyncedAt === undefined ? 'not this session' : <DateTimeText time={lastSyncedAt} />}
      </p>
      <p>
        {unsyncedCount === undefined ? 'counting…' : unsyncedCount === 0 ? 'up to date' : `${unsyncedCount} pending`}
      </p>
      {!online && <p className="text-warning">offline</p>}
      {error !== null && <p className="whitespace-pre-wrap text-error">error: {error}</p>}
      {configured && (
        <button className={clsx(paneButtonClass, 'self-end')} disabled={running} onClick={onSync}>
          {running ? '[syncing]' : '[sync now]'}
        </button>
      )}
    </>
  );
}
