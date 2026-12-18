import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const buildStamp = new Date().toISOString().replace('T', ' ').slice(0, 19)

export default defineConfig({
  define: {
    __APP_BUILD__: JSON.stringify(buildStamp)
  },
  plugins: [
    react(),
    {
      name: 'inject-app-build',
      transformIndexHtml(html) {
        return html.replace('</head>', `    <meta name="app-build" content="${buildStamp}" />\n  </head>`)
      }
    },
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: 'Solco — Servizi agromeccanici',
        short_name: 'Solco',
        description: 'Prenota servizi agromeccanici con operatore, escrow e fattura SDI.',
        lang: 'it',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#FAF9F4',
        theme_color: '#163816',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname.endsWith('supabase.co'),
            handler: 'NetworkOnly'
          },
          {
            urlPattern: ({ url }) => url.hostname.includes('arcgisonline.com'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-tiles',
              expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 14 }
            }
          }
        ]
      }
    })
  ],
  resolve: {
    alias: { '@': new URL('./src', import.meta.url).pathname }
  }
})