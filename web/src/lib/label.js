// Tata letak lembar label (cetak lewat dialog cetak peramban). Ukuran dalam milimeter, kertas A4 (210 x 297).
// Dua pratentu (keputusan 7 rencana M9): 3 x 8 pada A4 (label besar 70 x 37) dan 5 x 13 (label kecil 38 x 21,2).
export const TATA_LETAK = {
  'a4-3x8': { id: 'a4-3x8', nama: 'A4, 3 x 8 (70 x 37 mm)', kolom: 3, baris: 8, lebar: 70, tinggi: 37, kiri: 0, atas: 0.5, batang: 13, nama_maks: 30, huruf: { nama: 9, kode: 8, harga: 11 } },
  'kecil-5x13': { id: 'kecil-5x13', nama: 'Label kecil, 5 x 13 (38 x 21,2 mm)', kolom: 5, baris: 13, lebar: 38.1, tinggi: 21.2, kiri: 9.75, atas: 10.7, batang: 7.5, nama_maks: 22, huruf: { nama: 6, kode: 5.5, harga: 7 } },
}
export const KERTAS = { lebar: 210, tinggi: 297 }
export const MAKS_SALINAN = 20

export const labelPerLembar = (t) => t.kolom * t.baris

// Tiap barang ditulis `salinan` kali. Mengembalikan daftar label rata dalam urutan cetak.
export function susunLabel(barang, salinan = 1) {
  const n = Math.max(1, Math.min(MAKS_SALINAN, Math.floor(Number(salinan)) || 1))
  const hasil = []
  for (const b of barang) for (let i = 0; i < n; i++) hasil.push(b)
  return hasil
}

// Bagi label ke lembar-lembar sesuai tata letak. Lembar terakhir boleh tidak penuh.
export function bagiLembar(labelDaftar, t) {
  const per = labelPerLembar(t)
  const lembar = []
  for (let i = 0; i < labelDaftar.length; i += per) lembar.push(labelDaftar.slice(i, i + per))
  return lembar
}

export const jumlahLembar = (jumlahLabel, t) => Math.ceil(jumlahLabel / labelPerLembar(t))

// Nama dipotong bila terlalu panjang (diakhiri …).
export function potongNama(nama, maks) {
  const t = String(nama ?? '').trim().replace(/\s+/g, ' ')
  return t.length <= maks ? t : t.slice(0, Math.max(1, maks - 1)).trimEnd() + '…'
}

// Kode yang dicetak untuk satu barang: kode buatan didahulukan, lalu kode pertama; '' bila belum punya.
export function kodeCetak(b) {
  const k = b.kode || []
  return k.find((x) => x.startsWith('ITG-')) || k[0] || ''
}
