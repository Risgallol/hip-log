import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { db } from './db/db';
import { ensureSeeded } from './db/seed';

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
