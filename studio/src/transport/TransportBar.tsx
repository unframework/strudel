import clsx from 'clsx';
import type { SessionSnapshot } from '../session/session.ts';

function StatusDot({ on, label }: { on: boolean; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-secondary">
      <span className={clsx('size-2 rounded-full', on ? 'bg-primary' : 'border border-neutral')} />
      {label}
    </span>
  );
}

export function TransportBar({
  snapshot,
  onGo,
  onStop,
}: {
  snapshot: SessionSnapshot;
  onGo: () => void;
  onStop: () => void;
}) {
  return (
    <header className="flex items-center gap-3 border-b border-base-300 px-3 py-1.5">
      <span className="text-sm font-semibold tracking-wide">studio</span>
      <div className="flex gap-1">
        <button className="btn btn-sm btn-primary" onClick={onGo}>
          Go
        </button>
        <button className="btn btn-sm btn-outline" onClick={onStop}>
          Stop
        </button>
      </div>
      <StatusDot on={snapshot.transportRunning} label="transport" />
      <StatusDot on={snapshot.outputOn} label="output" />
      {snapshot.pending && <span className="loading loading-dots loading-xs text-secondary" />}
    </header>
  );
}
