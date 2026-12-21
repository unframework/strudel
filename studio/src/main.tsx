import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initialCode } from './initialCode.ts';
import { PromiseNotifier } from './promiseNotifier.ts';
import { loadRuntime } from './session/runtime.ts';
import { Session } from './session/session.ts';
import { getWebaudioClock } from './session/webaudioClock.ts';
import { loadWebaudioOutput } from './session/webaudioOutput.ts';
import { Studio } from './Studio.tsx';
import { InternalTransport } from './transport/internalTransport.ts';
import './index.css';

async function loadSessionFactory() {
  const [runtime, output] = await Promise.all([loadRuntime(), loadWebaudioOutput()]);
  return () => new Session(runtime, new InternalTransport(getWebaudioClock()), output);
}

const createSession = new PromiseNotifier(loadSessionFactory());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Studio createSession={createSession} initialCode={initialCode} />
  </StrictMode>,
);
