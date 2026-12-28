import { createContext, useContext, useEffect, type ReactNode } from 'react';
import type { PromiseNotifier } from '../promiseNotifier.ts';
import { useOptionalSnapshot, useSnapshot } from '../helpers/useSnapshot.ts';
import type { Session, SessionSnapshot } from './session.ts';
import type { SessionDeck } from './sessionDeck.ts';

const SessionDeckContext = createContext<PromiseNotifier<SessionDeck> | null>(null);

const noSession: SessionSnapshot = { live: false, pending: false, source: null, error: null };

export function useSessionDeckBoot() {
  const sessionDeck = useContext(SessionDeckContext);
  if (sessionDeck === null) throw new Error('no SessionDeckProvider');
  return useSnapshot(sessionDeck);
}

export function useSessionDeck(): SessionDeck | null {
  const boot = useSessionDeckBoot();
  return boot.status === 'fulfilled' ? boot.value : null;
}

export const useSession = (): Session | null => useOptionalSnapshot(useSessionDeck(), null);

export const useSessionSnapshot = (): SessionSnapshot => useOptionalSnapshot(useSession(), noSession);

export function SessionDeckProvider({
  sessionDeck,
  children,
}: {
  sessionDeck: PromiseNotifier<SessionDeck>;
  children: ReactNode;
}) {
  const boot = useSnapshot(sessionDeck);
  const deck = boot.status === 'fulfilled' ? boot.value : null;

  useEffect(() => () => deck?.stop(), [deck]);

  return <SessionDeckContext value={sessionDeck}>{children}</SessionDeckContext>;
}
