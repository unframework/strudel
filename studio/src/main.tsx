import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { createMockPatternStore, randomLatency } from './patterns/patternStore.ts';
import { PatternStoreProvider } from './patterns/PatternStoreProvider.tsx';
import { seedPatterns } from './patterns/seed.ts';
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
  return new SessionDeck(() => new Session(runtime, new InternalTransport(getWebaudioClock()), output));
}

const sessionDeckBoot = loadSessionDeck();
const patternStore = createMockPatternStore(seedPatterns, randomLatency);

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
