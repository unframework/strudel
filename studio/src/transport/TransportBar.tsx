import clsx from 'clsx';
import { useEffect, useRef } from 'react';
import type { SessionSnapshot } from '../session/session.ts';
import type { TransportSnapshot } from './internalTransport.ts';

function Status({ on, label }: { on: boolean; label: string }) {
  return (
    <span className={clsx(on ? 'text-base-content' : 'text-secondary')}>
      {on ? '●' : '○'} {label}
    </span>
  );
}

function CycleReadout({ getCycle }: { getCycle: () => number }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let frame = 0;
    const render = () => {
      ref.current!.textContent = getCycle().toFixed(1);
      frame = requestAnimationFrame(render);
    };
    render();
    return () => cancelAnimationFrame(frame);
  }, [getCycle]);

  return (
    <span>
      cycle <span ref={ref} className="tabular-nums" />
    </span>
  );
}

const buttonClass = 'btn btn-xs px-1 font-display text-xl font-normal uppercase';

export function TransportBar({
  session,
  transport,
  getCycle,
  onGo,
  onStop,
  onRestart,
}: {
  session: SessionSnapshot;
  transport: TransportSnapshot;
  getCycle: () => number;
  onGo: () => void;
  onStop: () => void;
  onRestart: () => void;
}) {
  return (
    <div className="flex items-center gap-4">
      <div className="flex gap-2">
        <button className={clsx(buttonClass, 'btn-primary')} onClick={onGo}>
          [go]
        </button>
        <button className={clsx(buttonClass, 'btn-ghost')} onClick={onStop}>
          [stop]
        </button>
      </div>
      <Status on={session.outputOn} label="output" />
      {session.pending && <span className="animate-pulse text-secondary">eval…</span>}
      <button className={clsx(buttonClass, 'btn-ghost')} onClick={onRestart}>
        [restart]
      </button>
      <Status on={transport.running} label="transport" />
      <span>{transport.cps * 60} cpm</span>
      <CycleReadout getCycle={getCycle} />
    </div>
  );
}
