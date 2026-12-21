import clsx from 'clsx';
import type { SessionSnapshot } from '../session/session.ts';

function Status({ on, label }: { on: boolean; label: string }) {
  return (
    <span className={clsx(on ? 'text-base-content' : 'text-secondary')}>
      {on ? '●' : '○'} {label}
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
    <div className="flex items-center gap-4">
      <div className="flex gap-2">
        <button className="btn btn-xs btn-primary px-1 font-display text-xl font-normal uppercase" onClick={onGo}>
          [go]
        </button>
        <button className="btn btn-xs btn-ghost px-1 font-display text-xl font-normal uppercase" onClick={onStop}>
          [stop]
        </button>
      </div>
      <Status on={snapshot.transportRunning} label="transport" />
      <Status on={snapshot.outputOn} label="output" />
      {snapshot.pending && <span className="animate-pulse text-secondary">eval…</span>}
    </div>
  );
}
