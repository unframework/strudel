import { useRef } from 'react';
import { CodeEditor } from './editor/CodeEditor.tsx';
import type { PromiseNotifier } from './promiseNotifier.ts';
import type { Session } from './session/session.ts';
import { TransportBar } from './transport/TransportBar.tsx';
import { useSnapshot } from './useSnapshot.ts';

function ErrorLine({ message }: { message: string }) {
  return (
    <footer className="border-t border-base-300 bg-base-200 px-2 py-1 whitespace-pre-wrap text-error">
      error: {message}
    </footer>
  );
}

function SessionTransport({ session, getCode }: { session: Session; getCode: () => string }) {
  const snapshot = useSnapshot(session);
  const transport = useSnapshot(session.transport);

  return (
    <TransportBar
      session={snapshot}
      transport={transport}
      getCycle={session.transport.currentCycle}
      onGo={() => session.go(getCode())}
      onStop={session.stop}
      onRestart={session.transport.start}
    />
  );
}

function SessionError({ session }: { session: Session }) {
  const { error } = useSnapshot(session);
  return error !== null && <ErrorLine message={error} />;
}

export function Studio({ session, initialCode }: { session: PromiseNotifier<Session>; initialCode: string }) {
  const boot = useSnapshot(session);
  const codeRef = useRef(initialCode);

  return (
    <div className="flex h-full flex-col bg-base-100 text-base-content">
      <header className="flex items-center gap-4 border-b border-base-300 bg-base-200 px-2 py-1">
        <span className="font-display text-2xl leading-none">studio</span>
        {boot.status === 'pending' && <span className="animate-pulse text-secondary">○ loading…</span>}
        {boot.status === 'fulfilled' && <SessionTransport session={boot.value} getCode={() => codeRef.current} />}
      </header>
      <main className="min-h-0 flex-1">
        <CodeEditor initialCode={initialCode} onChange={(code) => (codeRef.current = code)} />
      </main>
      {boot.status === 'fulfilled' && <SessionError session={boot.value} />}
      {boot.status === 'rejected' && <ErrorLine message={boot.error} />}
    </div>
  );
}
