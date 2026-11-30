/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const APP_SHELL_GLOBS = ['**/*.{js,css,html,svg,png,ico}']

const ANY_NGROK_SUBDOMAIN = '.ngrok-free.dev'

const LOCAL_BACKEND = 'http://localhost:8000'

const apiProxy = {
  '/auth': LOCAL_BACKEND,
  '/sync': LOCAL_BACKEND,
  '/health': LOCAL_BACKEND,
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'favicon.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Jadisventaire',
        short_name: 'Jadisventaire',
        description: "Inventaire hors ligne pour la maison de vacances",
        theme_color: '#be185d',
        background_color: '#fdf2f8',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: APP_SHELL_GLOBS,
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
  },
  server: {
    allowedHosts: [ANY_NGROK_SUBDOMAIN],
    proxy: apiProxy,
  },
})
