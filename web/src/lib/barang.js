// Pembantu tampilan daftar barang.

import { cocokKode } from './kode'

// habis: stok <= 0. menipis: stok <= batas minimum. Selain itu normal.
export function statusStok(b) {
  if (b.stok <= 0) return 'habis'
  if (b.stok <= b.batas_minimum) return 'menipis'
  return 'normal'
}

export function daftarKategori(barang) {
  return [...new Set(barang.map((b) => b.kategori).filter(Boolean))].sort((a, c) => a.localeCompare(c, 'id'))
}

export function saring(barang, kata, kategori) {
  const q = kata.trim().toLowerCase()
  const lewatKode = q ? cocokKode(barang, q) : undefined // kode persis (scanner) juga mencari barangnya
  return barang.filter(
    (b) => (!kategori || b.kategori === kategori) && (!q || b.nama.toLowerCase().includes(q) || b === lewatKode),
  )
}

export function inisial(nama) {
  const c = nama.trim().charAt(0)
  return c ? c.toUpperCase() : '?'
}

// Indeks warna tetap per nama, supaya kartu yang sama selalu berwarna sama.
export function indeksWarna(nama, jumlahWarna) {
  let h = 0
  for (const ch of nama) h = (h * 31 + ch.codePointAt(0)) >>> 0
  return h % jumlahWarna
}

// Penyaring halaman Barang (pemilik). 'semua' = barang aktif; nonaktif punya filter sendiri.
export function saringKelola(barang, kata, filter) {
  const q = kata.trim().toLowerCase()
  const lewatKode = q ? cocokKode(barang, q) : undefined
  return barang.filter((b) => {
    if (q && !b.nama.toLowerCase().includes(q) && b !== lewatKode) return false
    if (filter === 'nonaktif') return !b.aktif
    if (!b.aktif) return false
    if (filter === 'menipis') return statusStok(b) === 'menipis'
    if (filter === 'habis') return statusStok(b) === 'habis'
    return true
  })
}
