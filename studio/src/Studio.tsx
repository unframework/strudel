import { useEffect, useRef, useState } from 'react';
import { CodeEditor } from './editor/CodeEditor.tsx';
import type { PromiseNotifier } from './promiseNotifier.ts';
import type { Session } from './session/session.ts';
import { TransportBar, TransportReadout } from './transport/TransportBar.tsx';
import { useSnapshot } from './useSnapshot.ts';

function ErrorLine({ message }: { message: string }) {
  return (
    <footer className="border-t border-base-300 bg-base-200 px-2 py-1 whitespace-pre-wrap text-error">
      error: {message}
    </footer>
  );
}

function SessionTransport({ session, onGo }: { session: Session; onGo: () => void }) {
  const { live, pending } = useSnapshot(session);
  const { cps } = useSnapshot(session.transport);

  return (
    <TransportBar live={live} pending={pending} onGo={onGo} onStop={session.stop}>
      {live && <TransportReadout cps={cps} getCycle={session.transport.currentCycle} />}
    </TransportBar>
  );
}

function SessionError({ session }: { session: Session }) {
  const { error } = useSnapshot(session);
  return error !== null && <ErrorLine message={error} />;
}

export function Studio({
  createSession,
  initialCode,
}: {
  createSession: PromiseNotifier<() => Session>;
  initialCode: string;
}) {
  const boot = useSnapshot(createSession);
  const codeRef = useRef(initialCode);
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => () => session?.stop(), [session]);

  const go = async (create: () => Session) => {
    if (session?.getSnapshot().live) return session.go(codeRef.current);

    const next = create();
    setSession(next);
    await next.go(codeRef.current);
    if (next.getSnapshot().error !== null) next.stop();
  };

  return (
    <div className="flex h-full flex-col bg-base-100 text-base-content">
      <header className="flex items-center gap-4 border-b border-base-300 bg-base-200 px-2 py-1">
        <span className="font-display text-2xl leading-none">studio</span>
        {boot.status === 'pending' && <span className="animate-pulse text-secondary">○ loading…</span>}
        {boot.status === 'fulfilled' &&
          (session === null ? (
            <TransportBar live={false} pending={false} onGo={() => go(boot.value)} onStop={() => {}} />
          ) : (
            <SessionTransport session={session} onGo={() => go(boot.value)} />
          ))}
      </header>
      <main className="min-h-0 flex-1">
        <CodeEditor initialCode={initialCode} onChange={(code) => (codeRef.current = code)} />
      </main>
      {session !== null && <SessionError session={session} />}
      {boot.status === 'rejected' && <ErrorLine message={boot.error} />}
    </div>
  );
}
