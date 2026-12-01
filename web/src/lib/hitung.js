// Logika murni kasir. Semua uang bilangan bulat rupiah; tidak ada desimal.

export const MAKS_JUMLAH = 999
export const MAKS_BARIS = 50
export const MAKS_DIGIT_UANG = 9
export const PECAHAN_CEPAT = [5000, 10000, 20000, 50000, 100000]

export function batasiJumlah(n) {
  if (!Number.isFinite(n)) return 0
  return Math.min(MAKS_JUMLAH, Math.max(0, Math.floor(n)))
}

// items: [{ harga_jual, jumlah }]
export function totalKeranjang(items) {
  return items.reduce((t, it) => t + it.harga_jual * it.jumlah, 0)
}

export function jumlahBarang(items) {
  return items.reduce((t, it) => t + it.jumlah, 0)
}

// Bisa negatif: negatif berarti uang diterima masih kurang.
export function hitungKembalian(total, diterima) {
  return diterima - total
}

// Uang diterima diketik lewat papan angka sebagai string digit.
export function tambahDigitUang(teks, digit) {
  if (!/^\d$/.test(digit)) return teks
  if (teks === '' && digit === '0') return teks // tanpa nol di depan
  if (teks.length >= MAKS_DIGIT_UANG) return teks
  return teks + digit
}

// Untuk kolom yang boleh bernilai nol (modal awal shift, uang di laci): "0" yang diketik dianggap terisi, bukan kosong.
// Digit lain menggantikan "0" tunggal, dan "0" berikutnya diabaikan.
export function tambahDigitBoleh0(teks, digit) {
  if (!/^\d$/.test(digit)) return teks
  if (teks === '0') return digit === '0' ? teks : digit
  if (teks.length >= MAKS_DIGIT_UANG) return teks
  return teks + digit
}

export function hapusDigitUang(teks) {
  return teks.slice(0, -1)
}

export function nilaiUang(teks) {
  return teks === '' ? 0 : parseInt(teks, 10)
}

// Tombol cepat: Uang pas lalu pecahan tetap. Pecahan di bawah total tidak berguna dan dinonaktifkan.
export function tombolCepat(total) {
  return [
    { id: 'pas', nilai: total, pas: true, aktif: total > 0 },
    ...PECAHAN_CEPAT.map((nilai) => ({ id: String(nilai), nilai, pas: false, aktif: nilai >= total })),
  ]
}

// Tanda tangan isi keranjang. Dipakai agar id transaksi hanya dipakai ulang untuk keranjang yang sama persis.
export function tandaKeranjang(items) {
  return items
    .map((it) => `${it.id}:${it.jumlah}`)
    .sort()
    .join('|')
}

// Pesan untuk galat "Stok tidak cukup" dari server: data.kurang = [{ nama, stok, jumlah }]
export function pesanStokKurang(kurang) {
  return kurang
    .map((k) => `${k.nama}: diminta ${k.jumlah}, stok ${k.stok}`)
    .join('; ')
}

// Aturan stok (PRD §6). Kasir tidak boleh melebihi stok; pemilik boleh setelah konfirmasi.
// Mengembalikan 'ok' | 'tolak' | 'tanya'. Server tetap memeriksa ulang.
export function aturanStok({ stok, jumlahBaru, peran, izinMinus }) {
  if (jumlahBaru <= stok) return 'ok'
  if (peran !== 'pemilik') return 'tolak'
  return izinMinus ? 'ok' : 'tanya'
}
