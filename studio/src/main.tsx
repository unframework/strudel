import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { connectStoredControllerDevice } from './controller/controllerDevice.ts';
import { openPatternStore } from './patterns/openPatternStore.ts';
import { PatternSyncProvider } from './patterns/PatternSyncProvider.tsx';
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
  return new SessionDeck(
    output,
    (output) => new Session(runtime, new InternalTransport(getWebaudioClock()), output),
    runtime.prepare,
  );
}

const sessionDeckBoot = loadSessionDeck();
const patterns = openPatternStore();
connectStoredControllerDevice();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <PatternStoreProvider store={patterns.store}>
        <PatternSyncProvider sync={patterns.sync}>
          <SessionDeckProvider boot={sessionDeckBoot}>
            <Studio />
          </SessionDeckProvider>
        </PatternSyncProvider>
      </PatternStoreProvider>
    </BrowserRouter>
  </StrictMode>,
);
