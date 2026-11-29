import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH is set by the GitHub Pages workflow (the site lives at /hip-log/).
const base = process.env.BASE_PATH ?? '/';

// Shown in Data so you can tell which version the phone is running.
const buildId = new Date().toISOString().slice(0, 19).replace('T', ' ') + ' UTC';

export default defineConfig({
  base,
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // We register in main.tsx ourselves so we can check for updates on every app open.
      injectRegister: false,
      workbox: { clientsClaim: true, skipWaiting: true, cleanupOutdatedCaches: true },
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Hip log',
        short_name: 'Hip log',
        description: 'Hip rehab workout log',
        theme_color: '#2f6f5e',
        background_color: '#f6f7f5',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
    }),
  ],
});
