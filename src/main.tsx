import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Clean up any orphaned Service Worker from earlier dev-SW or preview sessions in dev mode
// so stale cached HTML/chunks never cause boot crashes or startup flicker.
if (import.meta.env.DEV && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  void (async () => {
    try {
      const hadController = Boolean(navigator.serviceWorker.controller);
      const registrations = await navigator.serviceWorker.getRegistrations();
      let removedAny = false;
      for (const reg of registrations) {
        const ok = await reg.unregister().catch(() => false);
        if (ok) removedAny = true;
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.includes('workbox') || k.includes('precache') || k.includes('sw'))
            .map((k) => caches.delete(k).catch(() => false))
        );
      }
      if (hadController && removedAny) {
        const flag = 'ludo_dev_sw_cleaned_v1';
        if (!sessionStorage.getItem(flag)) {
          sessionStorage.setItem(flag, '1');
          window.location.reload();
        }
      }
    } catch {
      // Never block app boot if Service Worker APIs are restricted
    }
  })();
}

createRoot(document.getElementById('root')!).render(<App />);
