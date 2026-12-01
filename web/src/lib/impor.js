// Impor dan ekspor CSV (M9.1): membaca berkas, memeriksa tiap baris terhadap daftar barang yang ada (pratinjau),
// membagi menjadi potongan, dan mengirim bertahap. Murni (tanpa Vue/DOM) supaya dipakai juga oleh skrip uji e2e.
// Server memeriksa ulang semuanya; pratinjau hanyalah saran.
import { bacaCsv, bacaRupiah, buatCsv } from './csv.js'
import { MAKS_KODE, RE_KODE } from './kode.js'

export { MAKS_KODE, RE_KODE }

export const BATAS_BARIS = 2000
export const BATAS_POTONGAN = 100
export const BATAS_BARIS_DEMO = 20
const MAKS_UANG = 1_000_000_000
const MAKS_STOK = 1_000_000_000
const MAKS_BATAS = 1_000_000
const MAKS_MASUK = 1_000_000

// Kolom canonical per jenis. `alias`: nama kolom lain (setelah dinormalkan) yang dikenali.
export const JENIS = {
  barang: {
    label: 'Barang',
    ringkas: 'Barang baru dan pembaruan data barang',
    kolom: ['nama', 'kategori', 'satuan', 'harga_jual', 'harga_modal', 'stok_awal', 'batas_minimum', 'aktif', 'kode', 'id'],
    alias: { stok: 'stok_awal' },
    wajib: ['nama', 'satuan', 'harga_jual', 'harga_modal'],
    contoh: [
      ['Kopi Susu 250 ml', 'Minuman', 'cup', '12000', '7000', '20', '5', 'ya', '8991234567890', ''],
      ['Teh Botol', 'Minuman', 'botol', '5.000', '3.500', '', '', '', '', ''],
    ],
  },
  stok: {
    label: 'Stok',
    ringkas: 'Hasil hitung fisik: stok yang benar',
    kolom: ['kode', 'nama', 'stok_baru', 'id'],
    alias: { stok: 'stok_baru' },
    wajib: ['stok_baru'],
    perluSalahSatu: ['id', 'kode', 'nama'],
    contoh: [
      ['8991234567890', '', '18', ''],
      ['', 'Teh Botol', '40', ''],
    ],
  },
  masuk: {
    label: 'Barang masuk',
    ringkas: 'Kulakan: stok bertambah',
    kolom: ['kode', 'nama', 'jumlah', 'harga_modal', 'id'],
    alias: {},
    wajib: ['jumlah'],
    perluSalahSatu: ['id', 'kode', 'nama'],
    contoh: [
      ['8991234567890', '', '24', '6.800', ''],
      ['', 'Teh Botol', '48', '', ''],
    ],
  },
}

const normal = (h) => String(h).toLowerCase().replace(/[^a-z0-9]/g, '')
export const kunciNama = (n) => String(n).replace(/\s+/g, ' ').trim().toLowerCase()
const rapi = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const awalanRumus = (t) => /^[=+\-@\t\r]/.test(t)

export function templatCsv(jenis) {
  return buatCsv([JENIS[jenis].kolom])
}

// Sel teks yang diawali = + - @ diberi awalan ' supaya Excel/Sheets tidak membacanya sebagai rumus (angka biasa dibiarkan).
export function amankanSel(v) {
  const s = v === null || v === undefined ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) return "'" + s
  return s
}

export function csvEkspor(barang) {
  const kepala = ['id', 'nama', 'kategori', 'satuan', 'harga_jual', 'harga_modal', 'stok', 'batas_minimum', 'aktif', 'kode']
  const isi = barang.map((b) => [
    b.id, amankanSel(b.nama), amankanSel(b.kategori), amankanSel(b.satuan), b.harga_jual, b.harga_modal, b.stok, b.batas_minimum,
    b.aktif ? 'ya' : 'tidak', amankanSel((b.kode || []).join('|')),
  ])
  return buatCsv([kepala, ...isi])
}

// ---- Membaca tabel dari teks CSV ----
// Mengembalikan { galat } atau { jenis, kolom (urutan di berkas), baris: [{no, mentah, sel}], peringatan: [] }.
export function bacaTabel(teks, jenis) {
  const def = JENIS[jenis]
  const { baris } = bacaCsv(teks)
  if (!baris.length) return { galat: 'Berkas kosong.' }
  const kepala = baris[0].map((h) => {
    const n = normal(h)
    const kanon = def.kolom.find((k) => normal(k) === n)
    return kanon || def.alias[n] || null
  })
  const dikenal = new Set()
  for (let i = 0; i < kepala.length; i++) {
    if (!kepala[i]) continue
    if (dikenal.has(kepala[i])) return { galat: `Kolom "${kepala[i]}" muncul dua kali di baris judul.` }
    dikenal.add(kepala[i])
  }
  const hilang = def.wajib.filter((k) => !dikenal.has(k))
  if (hilang.length) {
    return { galat: `Kolom wajib tidak ada di baris judul: ${hilang.join(', ')}. Unduh templat untuk melihat susunan yang benar.` }
  }
  if (def.perluSalahSatu && !def.perluSalahSatu.some((k) => dikenal.has(k))) {
    return { galat: 'Perlu salah satu kolom: kode, nama, atau id, supaya barangnya dikenali.' }
  }
  const data = baris.slice(1)
  if (!data.length) return { galat: 'Berkas hanya berisi baris judul, tidak ada data.' }
  if (data.length > BATAS_BARIS) return { galat: `Berkas berisi ${data.length} baris. Batasnya ${BATAS_BARIS} baris per berkas; pecah menjadi beberapa berkas.` }
  const peringatan = []
  const abaikan = baris[0].filter((h, i) => !kepala[i] && rapi(h) !== '')
  if (abaikan.length) peringatan.push(`Kolom tidak dikenal diabaikan: ${abaikan.map(rapi).join(', ')}.`)
  return {
    jenis,
    judul: baris[0],
    baris: data.map((r, i) => {
      const sel = {}
      kepala.forEach((k, j) => {
        if (k) sel[k] = r[j] === undefined ? '' : r[j]
      })
      return { no: i + 2, mentah: r, sel }
    }),
    peringatan,
  }
}

// ---- Pratinjau ----
function bangunIndeks(barang) {
  const porId = new Map()
  const porKode = new Map()
  const porNama = new Map()
  for (const b of barang) {
    porId.set(b.id, b)
    for (const k of b.kode || []) porKode.set(k.toLowerCase(), b)
    const kn = kunciNama(b.nama)
    porNama.set(kn, [...(porNama.get(kn) || []), b])
  }
  return { porId, porKode, porNama }
}

function bacaKode(teks) {
  const daftar = String(teks ?? '').split('|').map(rapi).filter(Boolean)
  if (daftar.length > MAKS_KODE) return { galat: `Paling banyak ${MAKS_KODE} kode per barang` }
  const lihat = new Set()
  for (const k of daftar) {
    if (awalanRumus(k)) return { galat: 'Isi sel diawali = + - atau @ (dianggap rumus)' }
    if (!RE_KODE.test(k)) return { galat: `Kode "${k.slice(0, 20)}" tidak sah (3 sampai 40 karakter: huruf, angka, titik, garis bawah, strip)` }
    if (lihat.has(k.toLowerCase())) return { galat: 'Kode kembar dalam satu baris' }
    lihat.add(k.toLowerCase())
  }
  return { daftar }
}

function bacaYaTidak(teks) {
  const s = rapi(teks).toLowerCase()
  if (s === '') return { kosong: true }
  if (['ya', 'y', 'true', '1', 'aktif', 'benar'].includes(s)) return { nilai: true }
  if (['tidak', 't', 'n', 'false', '0', 'nonaktif', 'salah'].includes(s)) return { nilai: false }
  return { galat: 'Aktif harus ya atau tidak' }
}

// Bilangan bulat dari sel dengan rentang. wajib: kosong dianggap galat.
function bacaBulat(teks, { nama, min = 0, maks, wajib = false }) {
  const r = bacaRupiah(teks)
  if (r.kosong) return wajib ? { galat: `${nama} kosong` } : { kosong: true }
  if (r.galat) return { galat: `${nama}: ${r.galat.charAt(0).toLowerCase()}${r.galat.slice(1)}` }
  if (r.nilai < min || r.nilai > maks) return { galat: `${nama} harus antara ${min} dan ${maks.toLocaleString('id-ID')}` }
  return { nilai: r.nilai }
}

function cocokkan(sel, indeks, kodeDaftar) {
  const id = rapi(sel.id)
  if (id) {
    const b = indeks.porId.get(id)
    return b ? { barang: b } : { galat: 'Id tidak dikenal di Sheet ini (berkas dari Sheet lain?)' }
  }
  const dariKode = new Map()
  for (const k of kodeDaftar) {
    const b = indeks.porKode.get(k.toLowerCase())
    if (b) dariKode.set(b.id, b)
  }
  if (dariKode.size > 1) return { galat: 'Kode cocok dengan lebih dari satu barang' }
  if (dariKode.size === 1) return { barang: [...dariKode.values()][0] }
  const nama = rapi(sel.nama)
  if (nama) {
    const l = indeks.porNama.get(kunciNama(nama)) || []
    if (l.length > 1) return { galat: 'Nama kembar di Sheet; isi kolom id atau kode' }
    if (l.length === 1) return { barang: l[0] }
  }
  return { baru: true }
}

const bantuId = () => globalThis.crypto.randomUUID()

function periksaBarang(baris, indeks, buatId) {
  const pakaiNama = new Map()
  const pakaiKode = new Map()
  const pakaiId = new Map()
  return baris.map(({ no, sel }) => {
    const hasil = { no, nama: rapi(sel.nama), status: 'bermasalah', alasan: '', perubahan: [], catatan: '', kirim: null }
    const masalah = (alasan) => ({ ...hasil, alasan })

    const nama = rapi(sel.nama)
    if (!nama) return masalah('Nama kosong')
    if (nama.length > 100) return masalah('Nama lebih dari 100 huruf')
    const satuan = rapi(sel.satuan)
    if (!satuan) return masalah('Satuan kosong')
    if (satuan.length > 20) return masalah('Satuan lebih dari 20 huruf')
    const kategori = rapi(sel.kategori)
    if (kategori.length > 40) return masalah('Kategori lebih dari 40 huruf')
    if (awalanRumus(nama) || awalanRumus(satuan) || (kategori && awalanRumus(kategori))) return masalah('Isi sel diawali = + - atau @ (dianggap rumus)')
    const jual = bacaBulat(sel.harga_jual, { nama: 'Harga jual', maks: MAKS_UANG, wajib: true })
    if (jual.galat) return masalah(jual.galat)
    const modal = bacaBulat(sel.harga_modal, { nama: 'Harga modal', maks: MAKS_UANG, wajib: true })
    if (modal.galat) return masalah(modal.galat)
    const stokAwal = bacaBulat(sel.stok_awal, { nama: 'Stok awal', maks: MAKS_STOK })
    if (stokAwal.galat) return masalah(stokAwal.galat)
    const batas = bacaBulat(sel.batas_minimum, { nama: 'Batas minimum', maks: MAKS_BATAS })
    if (batas.galat) return masalah(batas.galat)
    const aktif = bacaYaTidak(sel.aktif)
    if (aktif.galat) return masalah(aktif.galat)
    const kode = bacaKode(sel.kode)
    if (kode.galat) return masalah(kode.galat)

    const cocok = cocokkan(sel, indeks, kode.daftar)
    if (cocok.galat) return masalah(cocok.galat)
    const ada = cocok.barang || null
    const kn = kunciNama(nama)

    // Bentrok dengan barang lain di Sheet.
    const pemilikNama = (indeks.porNama.get(kn) || []).find((b) => b.id !== ada?.id)
    if (pemilikNama) return masalah('Nama sudah dipakai barang lain di Sheet')
    for (const k of kode.daftar) {
      const p = indeks.porKode.get(k.toLowerCase())
      if (p && p.id !== ada?.id) return masalah(`Kode ${k} dipakai barang "${p.nama.slice(0, 40)}"`)
    }
    // Bentrok dengan baris lain di berkas (baris yang lebih awal menang).
    const id = ada ? ada.id : buatId()
    if (ada && pakaiId.has(ada.id)) return masalah(`Barang yang sama dengan baris ${pakaiId.get(ada.id)}`)
    if (pakaiNama.has(kn)) return masalah(`Nama kembar dengan baris ${pakaiNama.get(kn)}`)
    for (const k of kode.daftar) {
      if (pakaiKode.has(k.toLowerCase())) return masalah(`Kode ${k} kembar dengan baris ${pakaiKode.get(k.toLowerCase())}`)
    }
    pakaiNama.set(kn, no)
    for (const k of kode.daftar) pakaiKode.set(k.toLowerCase(), no)
    if (ada) pakaiId.set(ada.id, no)

    const kirim = {
      no, id, baru: !ada, nama, kategori: kategori || null, satuan, harga_jual: jual.nilai, harga_modal: modal.nilai,
      stok_awal: ada ? 0 : stokAwal.nilai ?? 0, batas_minimum: batas.nilai ?? null, aktif: aktif.nilai ?? null, kode: kode.daftar.length ? kode.daftar : null,
    }
    if (!ada) {
      return { ...hasil, status: 'baru', kirim, catatan: (stokAwal.nilai ?? 0) > 0 ? `Stok awal ${stokAwal.nilai}` : '' }
    }
    const ubah = []
    if (ada.nama !== nama) ubah.push('nama')
    if (kategori && ada.kategori !== kategori) ubah.push('kategori')
    if (ada.satuan !== satuan) ubah.push('satuan')
    if (ada.harga_jual !== jual.nilai) ubah.push('harga_jual')
    if (ada.harga_modal !== modal.nilai) ubah.push('harga_modal')
    if (batas.nilai !== undefined && ada.batas_minimum !== batas.nilai) ubah.push('batas_minimum')
    if (aktif.nilai !== undefined && ada.aktif !== aktif.nilai) ubah.push('aktif')
    if (kode.daftar.length && (ada.kode || []).join('|') !== kode.daftar.join('|')) ubah.push('kode')
    const catatan = (stokAwal.nilai ?? 0) > 0 ? 'Stok awal diabaikan: barang sudah ada' : ''
    return { ...hasil, status: ubah.length ? 'diperbarui' : 'sama', perubahan: ubah, kirim, catatan }
  })
}

function periksaBarisBarangAda(baris, indeks, jenis, buatId) {
  const pakaiBarang = new Map()
  return baris.map(({ no, sel }) => {
    const hasil = { no, nama: rapi(sel.nama) || rapi(sel.kode) || rapi(sel.id), status: 'bermasalah', alasan: '', perubahan: [], catatan: '', kirim: null }
    const masalah = (alasan) => ({ ...hasil, alasan })
    const kode = bacaKode(sel.kode)
    if (kode.galat) return masalah(kode.galat)
    if (!rapi(sel.id) && !rapi(sel.nama) && !kode.daftar.length) return masalah('Isi kode atau nama barang')
    const cocok = cocokkan(sel, indeks, kode.daftar)
    if (cocok.galat) return masalah(cocok.galat)
    if (cocok.baru) return masalah('Barang tidak ditemukan')
    const b = cocok.barang
    hasil.nama = b.nama

    if (jenis === 'stok') {
      const baru = bacaBulat(sel.stok_baru, { nama: 'Stok baru', maks: MAKS_STOK, wajib: true })
      if (baru.galat) return masalah(baru.galat)
      if (pakaiBarang.has(b.id)) return masalah(`Barang yang sama dengan baris ${pakaiBarang.get(b.id)}`)
      pakaiBarang.set(b.id, no)
      if (baru.nilai === b.stok) return { ...hasil, status: 'sama', catatan: `Stok sudah ${b.stok}` }
      return {
        ...hasil, status: 'diperbarui', perubahan: [`stok ${b.stok} → ${baru.nilai}`],
        kirim: { no, id: buatId(), id_barang: b.id, stok_lama: b.stok, stok_baru: baru.nilai },
      }
    }
    const jumlah = bacaBulat(sel.jumlah, { nama: 'Jumlah', min: 1, maks: MAKS_MASUK, wajib: true })
    if (jumlah.galat) return masalah(jumlah.galat)
    const modal = bacaBulat(sel.harga_modal, { nama: 'Harga modal', maks: MAKS_UANG })
    if (modal.galat) return masalah(modal.galat)
    if (b.stok + jumlah.nilai > MAKS_STOK) return masalah('Stok terlalu besar')
    const ubah = [`stok ${b.stok} → ${b.stok + jumlah.nilai}`]
    if (modal.nilai !== undefined && modal.nilai !== b.harga_modal) ubah.push(`modal ${b.harga_modal} → ${modal.nilai}`)
    return {
      ...hasil, status: 'diperbarui', perubahan: ubah,
      kirim: { no, id: buatId(), id_barang: b.id, jumlah: jumlah.nilai, harga_modal: modal.nilai ?? null },
    }
  })
}

// Pratinjau seluruh baris. `barang` = daftar barang lengkap dari server (yang baru dimuat).
export function periksa(jenis, tabel, barang, { buatId = bantuId } = {}) {
  const indeks = bangunIndeks(barang)
  if (jenis === 'barang') return periksaBarang(tabel.baris, indeks, buatId)
  return periksaBarisBarangAda(tabel.baris, indeks, jenis, buatId)
}

export function ringkasan(hasil) {
  const r = { baru: 0, diperbarui: 0, sama: 0, bermasalah: 0 }
  for (const h of hasil) r[h.status]++
  return r
}

// Baris yang akan dikirim: hanya yang baru atau diperbarui.
export const barisKirim = (hasil) => hasil.filter((h) => h.status === 'baru' || h.status === 'diperbarui').map((h) => h.kirim)

export function bagi(daftar, ukuran = BATAS_POTONGAN) {
  const hasil = []
  for (let i = 0; i < daftar.length; i += ukuran) hasil.push(daftar.slice(i, i + ukuran))
  return hasil
}

// CSV berisi baris bermasalah (isi asli + kolom alasan) untuk diperbaiki lalu diimpor lagi.
export function csvBermasalah(tabel, hasil) {
  const bermasalah = hasil.filter((h) => h.status === 'bermasalah')
  const peta = new Map(tabel.baris.map((b) => [b.no, b.mentah]))
  const isi = bermasalah.map((h) => [...(peta.get(h.no) || []).map(amankanSel), h.alasan])
  return buatCsv([[...tabel.judul, 'alasan_bermasalah'], ...isi])
}

const tungguBawaan = (ms) => new Promise((r) => setTimeout(r, ms))

// Mengirim baris bertahap, 100 per permintaan dan berurutan (penjualan kasir tetap mendapat giliran kunci tulis).
// Potongan yang gagal karena jaringan atau "Server sibuk" diulang dengan baris dan id yang sama (aman: server idempoten).
// Setelah satu potongan menyerah, pengiriman berhenti; `sisa` = baris yang belum terkonfirmasi, bisa dikirim lagi.
export async function kirimImpor({ jenis, berkas, alasan, baris, kirim, ukuran = BATAS_POTONGAN, coba = 3, tunggu = tungguBawaan, saatKemajuan }) {
  const potongan = bagi(baris, ukuran)
  const hasil = new Map()
  let berhenti = ''
  let selesai = 0
  for (let i = 0; i < potongan.length; i++) {
    let r
    for (let t = 0; t < coba; t++) {
      r = await kirim({ jenis, berkas, ...(alasan ? { alasan } : {}), baris: potongan[i] })
      if (r.ok) break
      const bisaUlang = r.jaringan || /sibuk/i.test(r.galat || '')
      if (!bisaUlang || t === coba - 1) break
      await tunggu(1500 * 2 ** t)
    }
    if (!r.ok) {
      berhenti = r.galat || 'Gagal menyimpan'
      break
    }
    for (const h of r.data.hasil) hasil.set(h.no, h)
    selesai++
    saatKemajuan?.({ selesai, total: potongan.length, baris: hasil.size })
  }
  const sisa = baris.filter((b) => !hasil.has(b.no))
  return { hasil, sisa, berhenti }
}
