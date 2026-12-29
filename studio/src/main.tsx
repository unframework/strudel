import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { openSyncedPatternStore } from './patterns/syncedPatternStore.ts';
import { PatternStoreProvider } from './patterns/PatternStoreProvider.tsx';
import { loadRuntime } from './session/runtime.ts';
import { Session } from './session/session.ts';
import { SessionDeck } from './session/sessionDeck.ts';
import { SessionDeckProvider } from './session/SessionDeckProvider.tsx';
import { getWebaudioClock } from './session/webaudioClock.ts';
import { loadWebaudioOutput } from './session/webaudioOutput.ts';
import { Studio } from './Studio.tsx';
import { InternalTransport } from './transport/internalTransport.ts';
import './index.css';

async function loadSessionDeck() {
  const [runtime, output] = await Promise.all([loadRuntime(), loadWebaudioOutput()]);
  return new SessionDeck(output, (output) => new Session(runtime, new InternalTransport(getWebaudioClock()), output));
}

const sessionDeckBoot = loadSessionDeck();
const patternStore = openSyncedPatternStore();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <PatternStoreProvider store={patternStore}>
        <SessionDeckProvider boot={sessionDeckBoot}>
          <Studio />
        </SessionDeckProvider>
      </PatternStoreProvider>
    </BrowserRouter>
  </StrictMode>,
);
