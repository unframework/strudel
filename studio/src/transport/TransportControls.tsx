import clsx from 'clsx';
import { useEffect, useRef } from 'react';
import { useSnapshot } from '../helpers/useSnapshot.ts';
import { useDeck, useSessionState } from '../session/SessionDeckProvider.tsx';
import type { InternalTransport } from './internalTransport.ts';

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

function TransportReadout({ transport }: { transport: InternalTransport }) {
  const { cps } = useSnapshot(transport);

  return (
    <>
      <span>{cps * 60} cpm</span>
      <CycleReadout getCycle={transport.currentCycle} />
    </>
  );
}

const buttonClass = 'btn btn-xs px-1 font-display text-xl font-normal uppercase';

export function TransportControls({ onGo }: { onGo: (() => void) | undefined }) {
  const { isReady, bootError, stop } = useDeck();
  const { live, pending, transport } = useSessionState();

  if (bootError !== undefined) return null;

  return (
    <div className="flex items-center gap-4">
      <div className="flex gap-2">
        <button className={clsx(buttonClass, 'btn-primary')} disabled={onGo === undefined} onClick={onGo}>
          [go]
        </button>
        <button className={clsx(buttonClass, 'btn-ghost')} disabled={!isReady} onClick={stop}>
          [stop]
        </button>
      </div>
      {isReady ? (
        <span className={clsx(live ? 'text-base-content' : 'text-secondary')}>{live ? '● playing' : '○ stopped'}</span>
      ) : (
        <span className="animate-pulse text-secondary">○ loading…</span>
      )}
      {pending && <span className="animate-pulse text-secondary">eval…</span>}
      {transport !== null && live && <TransportReadout transport={transport} />}
    </div>
  );
}
