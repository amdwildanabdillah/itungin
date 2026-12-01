import { formatRupiah } from './uang'

// Nomor WA Indonesia ke format internasional tanpa plus: 0812… / 812… / +62812… -> 62812…
// Mengembalikan '' bila kosong atau tidak masuk akal (maka WhatsApp meminta pengguna memilih kontak).
export function normalisasiNomorWa(masukan) {
  let n = String(masukan || '').replace(/\D/g, '')
  if (!n) return ''
  if (n.startsWith('0')) n = '62' + n.slice(1)
  else if (n.startsWith('8')) n = '62' + n
  if (!n.startsWith('62')) return ''
  return n.length >= 10 && n.length <= 15 ? n : ''
}

// waktu server berbentuk 2026-11-29T17:45:10+07:00 (sudah zona Jakarta): dipotong, bukan dikonversi.
export function waktuTampil(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(iso))
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}.${m[5]}` : ''
}

// hasil = jawaban buatTransaksi: { transaksi, item:[{ nama_barang, jumlah, harga_jual, subtotal }] }
export function teksStruk(namaUsaha, hasil) {
  const t = hasil.transaksi
  // Penjualan yang belum terkirim ke server belum punya nomor: nomor dibuat server.
  const baris = [`*${namaUsaha}*`, `No: ${t.nomor || 'menyusul'}`, waktuTampil(t.waktu), '------------------------']
  for (const i of hasil.item) {
    baris.push(i.nama_barang, `${i.jumlah} x ${formatRupiah(i.harga_jual)} = ${formatRupiah(i.subtotal)}`)
  }
  baris.push('------------------------', `Total: ${formatRupiah(t.total)}`)
  if (t.metode === 'qris') {
    baris.push('Dibayar: QRIS')
  } else {
    baris.push(`Diterima: ${formatRupiah(t.diterima)}`, `Kembalian: ${formatRupiah(t.kembalian)}`)
  }
  baris.push('', 'Terima kasih sudah berbelanja!')
  return baris.filter((b, i) => b !== '' || i === baris.length - 2).join('\n')
}

export function tautanWa(nomor, teks) {
  return `https://wa.me/${nomor}?text=${encodeURIComponent(teks)}`
}
