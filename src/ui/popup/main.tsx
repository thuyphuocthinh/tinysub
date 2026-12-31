import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/tokens.css';
import { PopupApp } from './popup-app';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Missing #root element in popup.html');
}

createRoot(rootEl).render(
  <StrictMode>
    <PopupApp />
  </StrictMode>,
);
