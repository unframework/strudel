import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useAsync, type AsyncState } from '../helpers/async.ts';
import { useOptionalSnapshot } from '../helpers/useSnapshot.ts';
import type { Session, SessionSnapshot } from './session.ts';
import type { SessionDeck } from './sessionDeck.ts';

const SessionDeckBoot = createContext<AsyncState<SessionDeck> | null>(null);

const noSession: SessionSnapshot = { live: false, pending: false, source: null, error: null };

export function useSessionDeckBoot(): AsyncState<SessionDeck> {
  const boot = useContext(SessionDeckBoot);
  if (boot === null) throw new Error('no SessionDeckProvider');
  return boot;
}

export const useSessionDeck = (): SessionDeck | null => useSessionDeckBoot()[0] ?? null;

export const useSession = (): Session | null => useOptionalSnapshot(useSessionDeck(), null);

export const useSessionSnapshot = (): SessionSnapshot => useOptionalSnapshot(useSession(), noSession);

export function SessionDeckProvider({ boot, children }: { boot: Promise<SessionDeck>; children: ReactNode }) {
  const state = useAsync(() => boot, [boot]);
  const [deck] = state;

  useEffect(() => () => deck?.stop(), [deck]);

  return <SessionDeckBoot value={state}>{children}</SessionDeckBoot>;
}
