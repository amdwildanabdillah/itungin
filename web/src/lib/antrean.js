// Logika murni antrean penjualan di HP (M7). Setiap penjualan ditulis ke antrean lebih dulu, layar langsung sukses,
// lalu dikirim ke server di latar belakang. Aturan lengkap: docs/04-teknis.md §5.
import { formatRupiah } from './uang'
import { tanggalJamDari } from './tanggal'

export const STATUS = { MENUNGGU: 'menunggu', MENGIRIM: 'mengirim', DITOLAK: 'ditolak' }
export const MAKS_PERCOBAAN_SEMENTARA = 5
const JEDA_MS = [5000, 15000, 45000, 120000, 300000]

const JAKARTA_MS = 7 * 3600 * 1000

// Waktu Jakarta berformat server: 2026-11-29T09:00:00+07:00 (Jakarta tanpa waktu musim panas, jadi selalu +07:00).
export function waktuJakarta(ms = Date.now()) {
  return new Date(ms + JAKARTA_MS).toISOString().slice(0, 19) + '+07:00'
}

export function jedaCoba(percobaan) {
  return JEDA_MS[Math.min(Math.max(percobaan, 1), JEDA_MS.length) - 1]
}

// item: [{ id, nama, harga_jual, jumlah }] dari keranjang. Uang tidak pernah desimal.
export function buatEntri({ id, akun, shiftId, metode, item, diterima, izinStokMinus = false, luring = false, sekarangMs = Date.now() }) {
  const baris = item.map((b) => ({ id_barang: b.id, nama: b.nama, harga_jual: b.harga_jual, jumlah: b.jumlah }))
  const total = baris.reduce((t, b) => t + b.harga_jual * b.jumlah, 0)
  const qris = metode === 'qris'
  return {
    id,
    akun_id: akun.id,
    akun_nama: akun.nama,
    waktu: waktuJakarta(sekarangMs),
    dibuat_ms: sekarangMs,
    shift_id: shiftId,
    metode,
    item: baris,
    total,
    diterima: qris ? total : diterima,
    kembalian: qris ? 0 : diterima - total,
    izinStokMinus: !!izinStokMinus,
    luring: !!luring && !qris, // QRIS tidak pernah dicatat saat offline
    status: STATUS.MENUNGGU,
    percobaan: 0,
    coba_lagi_ms: 0,
    galat: '',
    kode: '',
  }
}

// Isi permintaan `buatTransaksi` dari antrean. Harga dari HP tidak dipercaya server; total_klien hanya untuk pembanding.
export function bentukPermintaan(e) {
  const p = {
    id: e.id,
    antrean: true,
    waktu_klien: e.waktu,
    id_shift_klien: e.shift_id,
    total_klien: e.total,
    metode: e.metode,
    item: e.item.map((b) => ({ id_barang: b.id_barang, jumlah: b.jumlah })),
    izinStokMinus: e.izinStokMinus,
    luring: e.luring,
  }
  if (e.metode === 'tunai') p.diterima = e.diterima
  return p
}

export const urutFifo = (daftar) => [...daftar].sort((a, b) => a.dibuat_ms - b.dibuat_ms || (a.id < b.id ? -1 : 1))

// Entri yang boleh dikirim sekarang oleh akun yang sedang masuk.
export function siapKirim(e, sekarangMs, akunId) {
  return e.akun_id === akunId && e.status === STATUS.MENUNGGU && e.coba_lagi_ms <= sekarangMs
}

// Jawaban server -> cara menanganinya: jaringan (berhenti, coba lagi nanti), token (jeda sampai masuk lagi),
// sementara (coba lagi dengan jeda), atau tolak (entri ditandai ditolak dan tetap terlihat).
export function klasifikasiGalat(r) {
  if (r.jaringan) return 'jaringan'
  if (r.galat === 'Tidak berhak') return 'token'
  if (r.kodeJaringan === 'balasan' || r.galat === 'Galat server' || /server sibuk/i.test(r.galat || '')) return 'sementara'
  return 'tolak'
}

export function pesanTolak(r) {
  const k = r.data?.kode
  if (k === 'harga') {
    return `Harga berubah: di layar ${formatRupiah(r.data.totalKlien)}, di server ${formatRupiah(r.data.totalServer)}.`
  }
  if (k === 'stok') {
    const l = (r.data.kurang || []).map((x) => `${x.nama} (stok ${x.stok}, diminta ${x.jumlah})`).join('; ')
    return `Stok di server tidak cukup: ${l}.`
  }
  if (k === 'shift') return 'Shift transaksi ini tidak cocok atau tidak ditemukan.'
  if (k === 'waktu') return 'Waktu penjualan di luar batas shift atau terlalu lama.'
  if (k === 'barang') return 'Ada barang yang sudah tidak tersedia (dihapus atau dinonaktifkan).'
  if (k === 'qris') return 'QRIS tidak bisa dicatat saat offline.'
  return r.galat || 'Ditolak server.'
}

// Jumlah per barang yang masih menunggu di antrean (menunggu atau mengirim). Entri ditolak tidak mengurangi stok
// tampilan: server belum mencatatnya.
export function kuantitasTertunda(daftar) {
  const hasil = {}
  for (const e of daftar) {
    if (e.status === STATUS.DITOLAK) continue
    for (const b of e.item) hasil[b.id_barang] = (hasil[b.id_barang] || 0) + b.jumlah
  }
  return hasil
}

// Stok di layar = stok server terakhir dikurangi penjualan yang belum terkirim.
export function stokDenganAntrean(barang, daftar) {
  const q = kuantitasTertunda(daftar)
  return barang.map((b) => (q[b.id] ? { ...b, stok: b.stok - q[b.id] } : b))
}

export function ringkasAntrean(daftar, akunId) {
  const r = { menunggu: 0, mengirim: 0, ditolak: 0, milikLain: 0, namaLain: [] }
  for (const e of daftar) {
    if (e.akun_id !== akunId) {
      r.milikLain++
      if (!r.namaLain.includes(e.akun_nama)) r.namaLain.push(e.akun_nama)
    } else r[e.status]++
  }
  r.tertunda = r.menunggu + r.mengirim
  return r
}

export const tertundaUntukShift = (daftar, shiftId) =>
  daftar.filter((e) => e.shift_id === shiftId && e.status !== STATUS.DITOLAK).length

// Teks untuk "Salin rincian" pada penjualan yang ditolak: cukup untuk mencatat ulang secara manual.
export function teksRincian(e) {
  const baris = [`Penjualan ${tanggalJamDari(e.waktu)} oleh ${e.akun_nama} (${e.metode === 'qris' ? 'QRIS' : 'tunai'})`]
  for (const b of e.item) baris.push(`${b.nama} x ${b.jumlah} @ ${formatRupiah(b.harga_jual)}`)
  baris.push(`Total di layar: ${formatRupiah(e.total)}`)
  if (e.metode === 'tunai') baris.push(`Diterima: ${formatRupiah(e.diterima)}, kembalian ${formatRupiah(e.kembalian)}`)
  if (e.galat) baris.push(`Alasan ditolak: ${e.galat}`)
  return baris.join('\n')
}
