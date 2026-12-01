// Tur 3 langkah untuk Pemilik. Penandanya di perangkat (localStorage), bukan di server.
export const KUNCI_TUR = 'kp_tur_selesai'

export const LANGKAH_TUR = [
  {
    judul: '1. Cara jual',
    isi: 'Buka shift dulu: menu Lainnya, lalu Shift. Lalu di menu Kasir ketuk barang untuk memasukkannya ke keranjang, dan ketuk Bayar. Isi uang diterima, kembaliannya dihitung sendiri.',
  },
  {
    judul: '2. Tambah barang',
    isi: 'Buka menu Barang, lalu ketuk Tambah barang. Isi nama, harga jual, harga modal, dan stok. Stok berkurang sendiri setiap ada penjualan.',
  },
  {
    judul: '3. Tutup shift',
    isi: 'Setelah selesai jualan, buka Lainnya, lalu Shift. Hitung uang di laci dan isi jumlahnya. Aplikasi menunjukkan selisihnya.',
  },
]

export function turSudahSelesai(penyimpanan = window.localStorage) {
  try {
    return penyimpanan.getItem(KUNCI_TUR) === '1'
  } catch {
    return true // penyimpanan tidak bisa dibaca: jangan mengganggu dengan tur yang tak bisa ditandai selesai
  }
}
export function tandaiTurSelesai(penyimpanan = window.localStorage) {
  try {
    penyimpanan.setItem(KUNCI_TUR, '1')
  } catch {
    /* abaikan */
  }
}
