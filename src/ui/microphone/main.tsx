import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/tokens.css';
import { MicrophonePage } from './microphone-page';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Missing #root element in microphone.html');
}

createRoot(rootEl).render(
  <StrictMode>
    <MicrophonePage />
  </StrictMode>,
);
