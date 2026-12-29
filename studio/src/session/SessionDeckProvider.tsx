import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useAsync } from '../helpers/async.ts';
import { useOptionalSnapshot } from '../helpers/useSnapshot.ts';
import type { InternalTransport } from '../transport/internalTransport.ts';
import type { ActiveHap, Output, SessionSnapshot } from './session.ts';
import type { SessionDeck } from './sessionDeck.ts';

export interface Deck {
  isReady: boolean;
  bootError: Error | undefined;
  output: Output | null;
  /** Throws until the deck has booted. */
  play: (code: string, source: string) => Promise<void>;
  /** Throws until the deck has booted. */
  stop: () => void;
}

export interface SessionState extends SessionSnapshot {
  transport: InternalTransport | null;
  queryHaps: () => ActiveHap[];
}

const DeckContext = createContext<{ deck: Deck; sessionDeck: SessionDeck | null } | null>(null);

const noSession: SessionSnapshot = { live: false, pending: false, source: null, error: null, playing: null };

const noHaps = (): ActiveHap[] => [];

function useDeckContext() {
  const context = useContext(DeckContext);
  if (context === null) throw new Error('no SessionDeckProvider');
  return context;
}

export const useDeck = (): Deck => useDeckContext().deck;

export function useSessionState(): SessionState {
  const session = useOptionalSnapshot(useDeckContext().sessionDeck, null);
  const snapshot = useOptionalSnapshot(session, noSession);
  return useMemo(
    () => ({ ...snapshot, transport: session?.transport ?? null, queryHaps: session?.queryHaps ?? noHaps }),
    [snapshot, session],
  );
}

function booted(sessionDeck: SessionDeck | undefined): SessionDeck {
  if (sessionDeck === undefined) throw new Error('session deck has not booted');
  return sessionDeck;
}

export function SessionDeckProvider({ boot, children }: { boot: Promise<SessionDeck>; children: ReactNode }) {
  const [sessionDeck, bootError] = useAsync(() => boot, [boot]);

  useEffect(() => () => sessionDeck?.stop(), [sessionDeck]);

  const context = useMemo(
    () => ({
      deck: {
        isReady: sessionDeck !== undefined,
        bootError,
        output: sessionDeck?.output ?? null,
        play: (code: string, source: string) => booted(sessionDeck).go(code, source),
        stop: () => booted(sessionDeck).stop(),
      },
      sessionDeck: sessionDeck ?? null,
    }),
    [sessionDeck, bootError],
  );

  return <DeckContext value={context}>{children}</DeckContext>;
}
