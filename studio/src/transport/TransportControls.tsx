import clsx from 'clsx';
import { useEffect, useRef } from 'react';
import { useWindowKeymap } from '../interaction/keyboard.tsx';
import type { Session } from '../session/session.ts';
import type { SessionDeck } from '../session/sessionDeck.ts';
import { useSession, useSessionDeckBoot, useSessionSnapshot } from '../session/SessionDeckProvider.tsx';
import type { Stage } from '../stage/stage.ts';
import { useSnapshot } from '../helpers/useSnapshot.ts';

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

function TransportReadout({ session }: { session: Session }) {
  const { cps } = useSnapshot(session.transport);

  return (
    <>
      <span>{cps * 60} cpm</span>
      <CycleReadout getCycle={session.transport.currentCycle} />
    </>
  );
}

const buttonClass = 'btn btn-xs px-1 font-display text-xl font-normal uppercase';

function DeckControls({ deck, stage }: { deck: SessionDeck; stage: Stage }) {
  const session = useSession();
  const { live, pending } = useSessionSnapshot();
  const { loading } = useSnapshot(stage);
  const go = () => stage.submit(deck.go);

  useWindowKeymap({
    'Mod-enter': go,
    'Mod-.': deck.stop,
  });

  return (
    <div className="flex items-center gap-4">
      <div className="flex gap-2">
        <button className={clsx(buttonClass, 'btn-primary')} disabled={loading !== null} onClick={go}>
          [go]
        </button>
        <button className={clsx(buttonClass, 'btn-ghost')} onClick={deck.stop}>
          [stop]
        </button>
      </div>
      <span className={clsx(live ? 'text-base-content' : 'text-secondary')}>{live ? '● playing' : '○ stopped'}</span>
      {pending && <span className="animate-pulse text-secondary">eval…</span>}
      {session !== null && live && <TransportReadout session={session} />}
    </div>
  );
}

export function TransportControls({ stage }: { stage: Stage }) {
  const boot = useSessionDeckBoot();

  if (boot.status === 'pending') return <span className="animate-pulse text-secondary">○ loading…</span>;
  if (boot.status === 'rejected') return null;
  return <DeckControls deck={boot.value} stage={stage} />;
}
