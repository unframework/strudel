import clsx from 'clsx';
import { useEffect, useRef, type ReactNode } from 'react';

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

export function TransportReadout({ cps, getCycle }: { cps: number; getCycle: () => number }) {
  return (
    <>
      <span>{cps * 60} cpm</span>
      <CycleReadout getCycle={getCycle} />
    </>
  );
}

const buttonClass = 'btn btn-xs px-1 font-display text-xl font-normal uppercase';

export function TransportBar({
  live,
  pending,
  onGo,
  onStop,
  children,
}: {
  live: boolean;
  pending: boolean;
  onGo: () => void;
  onStop: () => void;
  children?: ReactNode;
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
      <span className={clsx(live ? 'text-base-content' : 'text-secondary')}>{live ? '● playing' : '○ stopped'}</span>
      {pending && <span className="animate-pulse text-secondary">eval…</span>}
      {children}
    </div>
  );
}
