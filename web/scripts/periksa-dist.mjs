// Pemeriksaan hasil build sebelum diunggah ke hosting statis (Cloudflare Pages). Dijalankan otomatis oleh `npm run build`.
// Mencetak hanya NAMA variabel dan keadaannya, tidak pernah nilainya.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'
import { periksaUkuran } from './ukuran.mjs'

const akar = fileURLToPath(new URL('..', import.meta.url))
const dist = join(akar, 'dist')
const galat = []
const peringatan = []

if (!existsSync(join(dist, 'index.html'))) galat.push('dist/index.html tidak ada. Pastikan folder output hosting adalah "dist".')
if (!existsSync(join(dist, 'assets'))) galat.push('dist/assets tidak ada. Build tampaknya tidak lengkap.')
for (const b of ['sw.js', 'manifest.webmanifest', '_headers']) {
  if (!existsSync(join(dist, b))) galat.push(`dist/${b} tidak ada. Konfigurasi PWA di vite.config.js tidak menghasilkannya.`)
}
if (existsSync(join(dist, '404.html'))) {
  galat.push(
    'dist/404.html ada. Cloudflare Pages lalu mematikan mode SPA, dan membuka /riwayat langsung akan 404. Hapus berkas itu dari web/public.',
  )
}

// Pustaka cadangan pemindai hanya lewat import() dan di luar precache; bundel awal tidak boleh membengkak.
galat.push(...periksaUkuran(dist))

const env = loadEnv('production', akar, 'VITE_')
const diPages = !!(process.env.CF_PAGES || process.env.NETLIFY) // Cloudflare Pages mengisi CF_PAGES=1, Netlify mengisi NETLIFY=true saat build

if (!(env.VITE_API_URL || '').trim()) {
  const pesan = 'VITE_API_URL kosong. Aplikasi tidak bisa menghubungi server. Isi di Cloudflare Pages: Settings > Variables and Secrets.'
  if (diPages) galat.push(pesan)
  else peringatan.push(pesan + ' (abaikan bila ini build lokal tanpa .env)')
} else if (!/^https:\/\/script\.google\.com\/(a\/[^/]+\/)?macros\/s\/[^/]+\/exec$/.test(env.VITE_API_URL.trim())) {
  peringatan.push('VITE_API_URL tidak berbentuk https://script.google.com/macros/s/.../exec. Periksa salinannya.')
}

// Semua variabel VITE_* ikut tertanam di berkas JS yang diunduh siapa pun. Jangan pernah menaruh rahasia di sana.
for (const nama of Object.keys(env)) {
  if (/(TOKEN|PIN|SECRET|PASSWORD|PRIVATE|CREDENTIAL|API_?KEY)/i.test(nama)) {
    if ((env[nama] || '').trim()) {
      galat.push(`Variabel ${nama} bernama seperti rahasia dan berisi nilai, padahal variabel VITE_* tertanam di JS publik. Hapus dari .env dan dari Cloudflare Pages.`)
    } else {
      peringatan.push(`Variabel ${nama} bernama seperti rahasia (nilainya kosong). Hapus saja dari .env supaya tidak terisi tanpa sengaja.`)
    }
  }
}

for (const p of peringatan) console.warn('[periksa-dist] PERINGATAN: ' + p)
if (galat.length) {
  for (const g of galat) console.error('[periksa-dist] GAGAL: ' + g)
  process.exit(1)
}
console.log('[periksa-dist] OK: dist/index.html, dist/assets ada, tanpa 404.html' + (peringatan.length ? ' (dengan peringatan)' : ''))
