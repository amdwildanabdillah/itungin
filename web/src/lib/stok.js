// Tambah stok, barang masuk banyak sekaligus, dan koreksi stok. Aturan sama dengan server (Barang.gs); server tetap yang memutuskan.
import { BATAS, bacaAngka, validasiMasuk } from './barangForm'

export const BATAS_ALASAN = { min: 3, maks: 100 }
const rapikan = (t) => String(t ?? '').replace(/\s+/g, ' ').trim()

// "+ Stok" cepat: hanya jumlah. Harga modal tidak diubah (dikirim sama seperti harga modal sekarang).
export function validasiTambahStok(jumlahTeks) {
  const g = validasiMasuk({ jumlah: jumlahTeks, harga_modal: '0' })
  return g.jumlah ? { jumlah: g.jumlah } : {}
}
export function isiTambahStok({ id, barang, jumlahTeks }) {
  return { id, id_barang: barang.id, jumlah: bacaAngka(jumlahTeks), harga_modal: barang.harga_modal }
}

// Koreksi: stok yang benar (angka) dan alasan wajib.
export function validasiKoreksi({ stokBaruTeks, alasan }, stokSekarang) {
  const g = {}
  const n = bacaAngka(stokBaruTeks)
  if (String(stokBaruTeks ?? '').trim() === '' || n === null) g.stok_baru = 'Isi stok yang benar'
  else if (n > BATAS.stok) g.stok_baru = 'Angka terlalu besar'
  else if (n === stokSekarang) g.stok_baru = 'Sama dengan stok sekarang, tidak ada yang dikoreksi'
  const a = rapikan(alasan)
  if (a.length < BATAS_ALASAN.min) g.alasan = `Isi alasan koreksi (minimal ${BATAS_ALASAN.min} huruf)`
  else if (a.length > BATAS_ALASAN.maks) g.alasan = `Maksimal ${BATAS_ALASAN.maks} huruf`
  return g
}
export function isiKoreksi({ id, barang, stokBaruTeks, alasan }) {
  return { id, id_barang: barang.id, stok_lama: barang.stok, stok_baru: bacaAngka(stokBaruTeks), alasan: rapikan(alasan) }
}

// Selisih bertanda untuk pratinjau koreksi ("-3", "+5"); null bila belum valid.
export function selisihKoreksi(stokSekarang, stokBaruTeks) {
  const n = bacaAngka(stokBaruTeks)
  return n === null ? null : n - stokSekarang
}
export const tandaiSelisih = (n) => (n > 0 ? `+${n}` : String(n))

// ---- Barang masuk banyak sekaligus ----
export function barisMasukBaru(barang, buatId = () => crypto.randomUUID()) {
  return { id: buatId(), id_barang: barang.id, nama: barang.nama, satuan: barang.satuan, stok: barang.stok, jumlah: '', modal: String(barang.harga_modal), galat: {}, galatServer: '' }
}
// Memeriksa semua baris; mengembalikan true bila semuanya sah. Galat per baris ditulis di baris itu.
export function periksaBarisMasuk(baris) {
  let sah = baris.length > 0
  for (const b of baris) {
    b.galat = validasiMasuk({ jumlah: b.jumlah, harga_modal: b.modal })
    if (Object.keys(b.galat).length) sah = false
  }
  return sah
}
export const isiBarisMasuk = (b) => ({ id: b.id, id_barang: b.id_barang, jumlah: bacaAngka(b.jumlah), harga_modal: bacaAngka(b.modal) })

// Satu entri riwayat perubahan stok -> teks tampilan.
export function labelRiwayat(e) {
  const jenis = e.jenis || 'masuk'
  if (jenis === 'koreksi') return { judul: 'Koreksi stok', jumlah: tandaiSelisih(e.jumlah), detail: e.alasan ? `Alasan: ${e.alasan}` : '' }
  if (jenis === 'awal') return { judul: 'Stok awal', jumlah: tandaiSelisih(e.jumlah), detail: '' }
  return { judul: 'Barang masuk', jumlah: tandaiSelisih(e.jumlah), detail: '' }
}
export const teksStokBerubah = (e) => (e.stok_sebelum === null || e.stok_sebelum === undefined ? '' : `stok ${e.stok_sebelum} → ${e.stok_sesudah}`)
