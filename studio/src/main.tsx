import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { createPatternLoad, randomLoadLatency } from './patterns/loadPattern.ts';
import { PatternStore } from './patterns/patternStore.ts';
import { seedPatterns } from './patterns/seed.ts';
import { PromiseNotifier } from './promiseNotifier.ts';
import { loadRuntime } from './session/runtime.ts';
import { Session } from './session/session.ts';
import { SessionDeck } from './session/sessionDeck.ts';
import { SessionDeckProvider } from './session/SessionDeckProvider.tsx';
import { Stage } from './stage/stage.ts';
import { getWebaudioClock } from './session/webaudioClock.ts';
import { loadWebaudioOutput } from './session/webaudioOutput.ts';
import { Studio } from './Studio.tsx';
import { InternalTransport } from './transport/internalTransport.ts';
import './index.css';

async function loadSessionDeck() {
  const [runtime, output] = await Promise.all([loadRuntime(), loadWebaudioOutput()]);
  return new SessionDeck(() => new Session(runtime, new InternalTransport(getWebaudioClock()), output));
}

const sessionDeck = new PromiseNotifier(loadSessionDeck());
const store = new PatternStore(seedPatterns);
const stage = new Stage(store, createPatternLoad(store, randomLoadLatency), seedPatterns[0].id);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SessionDeckProvider sessionDeck={sessionDeck}>
        <Studio store={store} stage={stage} />
      </SessionDeckProvider>
    </BrowserRouter>
  </StrictMode>,
);
