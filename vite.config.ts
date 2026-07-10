import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages serves a project site under /<repo>/. The real base is set at
// deploy time via VITE_BASE (e.g. "/elmt-fieldkit/"); local dev uses "/".
const base = process.env.VITE_BASE ?? '/'

export default defineConfig({
  base,
  plugins: [
    svelte(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'ELMT Fieldkit',
        short_name: 'Fieldkit',
        description: 'Offline field data collection for biological surveys',
        theme_color: '#2f6b3a',
        background_color: '#f4f1ea',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'pwa-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // the species-DB seed (taxa.json ~2.6 MB) is precached so it is available
        // offline on first open; installed online from Pages, so the upfront cost is fine.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
      // Lets us verify the service worker in `vite dev` without a prod build.
      devOptions: { enabled: true, type: 'module' },
    }),
  ],
})
