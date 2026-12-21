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
        <footer className="border-t border-base-300 bg-base-200 px-2 py-1 whitespace-pre-wrap text-error">
          error: {snapshot.error}
        </footer>
      )}
    </div>
  );
}
