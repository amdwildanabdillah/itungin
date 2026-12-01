// Penjaga ukuran bundel (M9.3). Dipakai periksa-dist.mjs setelah build, dan dites di scripts/ukuran.test.js.
// Aturan: (1) pustaka cadangan pemindai hanya ada di assets/cadangan/ dan tidak ada di chunk lain, terutama bundel awal;
// (2) ia tidak masuk precache service worker; (3) ukurannya di bawah batas; (4) bundel awal (index) tidak membengkak.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

export const BATAS = {
  cadanganGzip: 300 * 1024, // keputusan 3 rencana M9: lebih dari ini pindah pustaka
  indexGzip: 52 * 1024, // 49,6 KB saat M9.3 ditulis; naik lebih dari ini harus disengaja
}
const TANDA_PUSTAKA = ['MultiFormatReader', 'NotFoundException', 'RGBLuminanceSource']

const gzip = (t) => gzipSync(t).length

export function periksaUkuran(dist) {
  const galat = []
  const aset = join(dist, 'assets')
  if (!existsSync(aset)) return ['dist/assets tidak ada']
  const js = readdirSync(aset).filter((f) => f.endsWith('.js'))
  const cadangan = existsSync(join(aset, 'cadangan')) ? readdirSync(join(aset, 'cadangan')).filter((f) => f.endsWith('.js')) : []

  for (const f of js) {
    const teks = readFileSync(join(aset, f), 'utf8')
    const tanda = TANDA_PUSTAKA.filter((t) => teks.includes(t))
    if (tanda.length) galat.push(`assets/${f} memuat pustaka pemindai cadangan (${tanda.join(', ')}). Pustaka itu hanya boleh ada di assets/cadangan/ dan hanya lewat import().`)
  }
  for (const f of cadangan) {
    const ukuran = gzip(readFileSync(join(aset, 'cadangan', f)))
    if (ukuran > BATAS.cadanganGzip) galat.push(`assets/cadangan/${f} ${Math.round(ukuran / 1024)} KB gzip melebihi batas ${BATAS.cadanganGzip / 1024} KB (pindah ke pustaka lain, lihat docs/04-teknis.md keputusan 3).`)
  }
  const index = js.filter((f) => f.startsWith('index-'))
  for (const f of index) {
    const ukuran = gzip(readFileSync(join(aset, f)))
    if (ukuran > BATAS.indexGzip) galat.push(`assets/${f} ${(ukuran / 1024).toFixed(1)} KB gzip melebihi anggaran bundel awal ${BATAS.indexGzip / 1024} KB.`)
  }
  const sw = join(dist, 'sw.js')
  if (existsSync(sw)) {
    const teks = readFileSync(sw, 'utf8')
    // Daftar precache memuat url berkas; aturan runtime hanya memuat awalan jalur, tanpa nama berkas.
    if (/assets\/cadangan\/[^"'`/]+\.js/.test(teks)) galat.push('sw.js memasukkan assets/cadangan/*.js ke precache. Pustaka cadangan harus lewat runtime cache saja.')
  }
  return galat
}
