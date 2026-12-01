import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { LanguageProvider } from './i18n';
import { SaasProvider } from './saas/SaasContext';
import SaasGate from './saas/SaasGate';
import './index.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    // Relative URL so registration works under a subpath; a failure
    // (e.g. inside a framed Space) must never break loading.
    navigator.serviceWorker.register('sw.js').catch(() => undefined);
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LanguageProvider>
      <SaasProvider>
        <SaasGate>
          <App />
        </SaasGate>
      </SaasProvider>
    </LanguageProvider>
  </React.StrictMode>,
);
