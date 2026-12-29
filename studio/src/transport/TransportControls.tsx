import clsx from 'clsx';
import { useOptionalSnapshot } from '../helpers/useSnapshot.ts';
import { useDeck, useSessionState } from '../session/SessionDeckProvider.tsx';
import { BeatDisplay } from './BeatDisplay.tsx';
import { LevelMeter } from './LevelMeter.tsx';

function BpmReadout() {
  const { live, transport } = useSessionState();
  const { cps } = useOptionalSnapshot(live ? transport : null, { cps: null });

  return (
    <span className={clsx('tabular-nums', cps === null && 'text-base-content/40')}>
      <span className="inline-block w-[3ch] text-right">{cps === null ? '---' : Math.round(cps * 240)}</span> bpm
    </span>
  );
}

const buttonClass = 'btn btn-xs px-1 font-display text-xl font-normal uppercase';

export function TransportControls({ onGo }: { onGo: (() => void) | undefined }) {
  const { isReady, stop } = useDeck();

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
      <BeatDisplay />
      <BpmReadout />
      <LevelMeter />
    </div>
  );
}
