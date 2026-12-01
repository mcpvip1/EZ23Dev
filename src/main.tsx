import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { LanguageProvider } from './i18n';
import { registerSwUpdateHandler } from './lib/appVersion';
import { SaasProvider } from './saas/SaasContext';
import SaasGate from './saas/SaasGate';
import './index.css';

// Register VitePWA Workbox Service Worker safely (supports offline usage on Cloudflare Pages)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    const updateSW = registerSW({
      immediate: true,
      onRegisterError() {
        // Ignore SW registration failure inside sandboxed preview frames
      },
    });
    registerSwUpdateHandler(updateSW);
  } catch {
    // Non-blocking fallback
  }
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
