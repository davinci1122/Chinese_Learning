import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// base: '/' locally, '/Chinese_Learning/' on GitHub Pages (set via VITE_BASE in CI).
const base = process.env.VITE_BASE || '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: '中国語 毎日3語',
        short_name: '毎日3語',
        description: '音声で覚える中国語単語',
        lang: 'ja',
        theme_color: '#c1272d',
        background_color: '#f6f5f3',
        display: 'standalone',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // precache app shell + word data (not the 51MB of clips)
        globPatterns: ['**/*.{js,css,html}', 'words.json'],
        maximumFileSizeToCacheInBytes: 1024 * 1024,
        runtimeCaching: [
          {
            // audio clips cache on first play, then work offline
            urlPattern: ({ url }) => url.pathname.endsWith('.mp3'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'clips',
              expiration: { maxEntries: 2000, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200, 206] },
              rangeRequests: true,
            },
          },
        ],
      },
    }),
  ],
  server: { host: true, port: 5173 },
});
