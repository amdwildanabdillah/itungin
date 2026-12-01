import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import { manifest } from './manifest.js'

const versi = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version

// https://vite.dev/config/
export default defineConfig({
  define: { __VERSI_APLIKASI__: JSON.stringify(versi) },
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      // 'prompt': versi baru tidak menggantikan yang berjalan sendiri (bisa memutus penjualan di tengah layar); pengguna memilih muat ulang.
      registerType: 'prompt',
      includeAssets: ['icons/favicon.svg', 'icons/favicon-32.png', 'icons/apple-touch-icon.png'],
      manifest,
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // Pustaka cadangan pemindai (iPhone) besar dan jarang dipakai: tidak ikut precache supaya pemasangan awal tidak
        // membengkak. Ia disimpan oleh aturan runtime di bawah saat pertama kali pemindai dibuka (online).
        globIgnores: ['**/assets/cadangan/**'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        // Permintaan ke Apps Script tidak pernah di-cache oleh service worker (data bisnis; antrean ditangani aplikasi).
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/assets/cadangan/'),
            handler: 'CacheFirst',
            options: { cacheName: 'pemindai-cadangan', expiration: { maxEntries: 8 } },
          },
          {
            urlPattern: ({ url }) => /(^|\.)fontshare\.com$/.test(url.hostname),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'font', expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // Semua kode pemindai cadangan (modul pembungkus dan pustakanya) dikumpulkan di assets/cadangan/.
        chunkFileNames: (c) => (c.name === 'pindaiCadangan' || c.moduleIds?.some((m) => m.includes('@zxing')) ? 'assets/cadangan/[name]-[hash].js' : 'assets/[name]-[hash].js'),
      },
    },
  },
  test: { environment: 'node' },
})
