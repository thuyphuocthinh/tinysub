import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/tokens.css';
import { SidePanelApp } from './sidepanel-app';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Missing #root element in sidepanel.html');
}

createRoot(rootEl).render(
  <StrictMode>
    <SidePanelApp />
  </StrictMode>,
);
