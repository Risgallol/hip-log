import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { db } from './db/db';
import { ensureSeeded } from './db/seed';
import { registerSW } from 'virtual:pwa-register';

// iOS keeps a home-screen app suspended instead of reloading it, so the service
// worker rarely looks for a new version on its own. Check on start, whenever the
// app comes back to the foreground, and hourly. With autoUpdate, a new version
// activates and the page reloads itself. Unsaved typing is only lost if an
// update lands mid-edit, and fields save on blur anyway.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
    setInterval(check, 60 * 60 * 1000);
  },
});

// Seed once, outside React, so StrictMode's double effects can't race it.
ensureSeeded(db)
  .catch((e) => console.error('Seeding failed', e))
  .finally(() => {
    navigator.storage?.persist?.().catch(() => {});
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
