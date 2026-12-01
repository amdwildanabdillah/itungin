// Web manifest PWA (dipakai vite.config.js). Dipisah supaya bisa diperiksa oleh tes dan skrip cek-pasang.
// Gambar di `screenshots` dibuat otomatis oleh `npm run ambil-screenshot` (Chrome tanpa kepala, data contoh).
export const manifest = {
  id: '/',
  name: 'Itungin',
  short_name: 'Itungin',
  description: 'Kasir dan stok untuk usaha kecil, datanya di Google Sheet milikmu sendiri dan tetap jalan saat sinyal putus.',
  lang: 'id',
  dir: 'ltr',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'any',
  background_color: '#eef1f7',
  theme_color: '#2f5bff',
  categories: ['business', 'productivity'],
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  screenshots: [
    { src: 'screenshots/kasir-sempit.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Kasir: ketuk barang, lalu Bayar' },
    { src: 'screenshots/dashboard-lebar.png', sizes: '1280x720', type: 'image/png', form_factor: 'wide', label: 'Dashboard: omzet, untung, dan barang terlaris' },
  ],
  shortcuts: [
    { name: 'Kasir', short_name: 'Kasir', description: 'Buka layar kasir', url: '/', icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
    { name: 'Riwayat', short_name: 'Riwayat', description: 'Lihat riwayat transaksi', url: '/riwayat', icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
  ],
}
