// Logika murni dashboard: teks selisih, skala grafik, ringkasan untuk pembaca layar. Uang bilangan bulat rupiah.
import { formatRupiah } from './uang'
import { labelPendek } from './tanggal'

export const potong = (arr, n) => arr.slice(-n)

// Selisih terhadap kemarin. Persen sengaja dihindari: kemarin bisa bernilai nol.
export function selisihTeks(sekarang, kemarin, jenis = 'uang') {
  if (sekarang === 0 && kemarin === 0) return { arah: 'kosong', teks: 'Belum ada penjualan' }
  if (kemarin === 0) return { arah: 'baru', teks: 'Kemarin belum ada penjualan' }
  const d = sekarang - kemarin
  if (d === 0) return { arah: 'sama', teks: 'Sama seperti kemarin' }
  const nilai = jenis === 'uang' ? formatRupiah(Math.abs(d)) : `${Math.abs(d)} transaksi`
  return { arah: d > 0 ? 'naik' : 'turun', teks: `${d > 0 ? 'Naik' : 'Turun'} ${nilai} dari kemarin` }
}

// Angka sumbu: di bawah 10.000 ditulis penuh, selebihnya ringkas (rb / jt).
export function formatRingkas(n) {
  if (n < 10000) return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const tulis = (x) => String(Math.round(x * 10) / 10).replace('.', ',')
  return n < 1_000_000 ? `${tulis(n / 1000)} rb` : `${tulis(n / 1_000_000)} jt`
}

// Batas atas sumbu dibulatkan ke 1, 2, atau 5 x 10^k. bulat = true untuk hitungan (tanpa tanda desimal).
export function skalaSumbu(maks, bulat = false) {
  if (!(maks > 0)) return { atas: bulat ? 2 : 1, ticks: bulat ? [0, 1, 2] : [0, 1] }
  const pangkat = Math.pow(10, Math.floor(Math.log10(maks)))
  const f = maks / pangkat
  let atas = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pangkat
  if (bulat && atas < 2) atas = 2
  const tengah = atas / 2
  const ticks = bulat && !Number.isInteger(tengah) ? [0, atas] : [0, tengah, atas]
  return { atas, ticks }
}

// Tinggi batang dalam piksel (bilangan bulat). Nilai positif selalu terlihat (minimal minPx).
export function tinggiBatang(nilai, atas, tinggi, minPx = 2) {
  if (!(nilai > 0) || !(atas > 0)) return 0
  return Math.min(tinggi, Math.max(minPx, Math.round((nilai / atas) * tinggi)))
}

// Label sumbu-x: semua bila sedikit, selain itu tiap n posisi dengan posisi terakhir selalu tampil.
export function tampilkanLabel(i, total, tiap = 5) {
  return total <= 10 || (total - 1 - i) % tiap === 0
}

export function ringkasanOmzet(tanggal, nilai) {
  const n = nilai.length
  const total = nilai.reduce((a, b) => a + b, 0)
  if (total === 0) return `Belum ada penjualan dalam ${n} hari terakhir.`
  let atas = 0
  let bawah = 0
  nilai.forEach((v, i) => {
    if (v > nilai[atas]) atas = i
    if (v < nilai[bawah]) bawah = i
  })
  return (
    `Omzet ${n} hari terakhir: total ${formatRupiah(total)}, rata-rata ${formatRupiah(Math.round(total / n))} per hari. ` +
    `Tertinggi ${formatRupiah(nilai[atas])} pada ${labelPendek(tanggal[atas])}. ` +
    `Terendah ${formatRupiah(nilai[bawah])} pada ${labelPendek(tanggal[bawah])}.`
  )
}

// Jam yang ditampilkan: dari satu jam sebelum transaksi pertama sampai satu jam sesudah yang terakhir, minimal 8 jam.
export function rentangJam(hitung) {
  const ada = hitung.map((v, h) => (v > 0 ? h : -1)).filter((h) => h >= 0)
  if (!ada.length) return null
  let dari = Math.max(0, ada[0] - 1)
  let sampai = Math.min(23, ada[ada.length - 1] + 1)
  while (sampai - dari + 1 < 8) {
    if (sampai < 23) sampai++
    if (sampai - dari + 1 < 8 && dari > 0) dari--
  }
  return { dari, sampai }
}

export const labelJam = (h) => `${String(h).padStart(2, '0')}.00`

export function ringkasanJam(hitung) {
  const total = hitung.reduce((a, b) => a + b, 0)
  if (total === 0) return 'Belum ada transaksi pada periode ini.'
  let puncak = 0
  hitung.forEach((v, h) => {
    if (v > hitung[puncak]) puncak = h
  })
  return `Jam paling ramai pukul ${labelJam(puncak)} sampai ${String(puncak).padStart(2, '0')}.59, ${hitung[puncak]} transaksi. Total ${total} transaksi.`
}
