import { useRef } from 'react';
import { CodeEditor } from './editor/CodeEditor.tsx';
import type { Session } from './session/session.ts';
import { useSession } from './session/useSession.ts';
import { TransportBar } from './transport/TransportBar.tsx';

export function Studio({ session, initialCode }: { session: Session; initialCode: string }) {
  const snapshot = useSession(session);
  const codeRef = useRef(initialCode);

  return (
    <div className="flex h-full flex-col bg-base-100 text-base-content">
      <TransportBar snapshot={snapshot} onGo={() => session.go(codeRef.current)} onStop={session.stop} />
      <main className="min-h-0 flex-1">
        <CodeEditor initialCode={initialCode} onChange={(code) => (codeRef.current = code)} />
      </main>
      {snapshot.error !== null && (
        <footer className="border-t border-base-300 px-3 py-1.5 font-mono text-sm whitespace-pre-wrap text-error">
          {snapshot.error}
        </footer>
      )}
    </div>
  );
}
