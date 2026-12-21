import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initialCode } from './initialCode.ts';
import { Session } from './session/session.ts';
import { createWebaudioEngine } from './session/webaudioEngine.ts';
import { Studio } from './Studio.tsx';
import './index.css';

const session = new Session(createWebaudioEngine());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Studio session={session} initialCode={initialCode} />
  </StrictMode>,
);
