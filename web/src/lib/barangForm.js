// Formulir barang: nilai angka disimpan sebagai teks di formulir, diubah ke bilangan bulat saat dikirim.
export const BATAS = { nama: 100, kategori: 40, satuan: 20, uang: 1_000_000_000, stok: 1_000_000_000, minimum: 1_000_000, masuk: 1_000_000 }

// Hanya digit. Mengembalikan null bila bukan bilangan bulat tak negatif.
export function bacaAngka(teks) {
  const t = String(teks ?? '').trim()
  if (!/^\d+$/.test(t)) return null
  const n = parseInt(t, 10)
  return Number.isSafeInteger(n) ? n : null
}

export const SATUAN_BAWAAN = 'pcs'

export function formKosong() {
  return { nama: '', kategori: '', satuan: SATUAN_BAWAAN, harga_jual: '', harga_modal: '', stok: '0', batas_minimum: '0' }
}

export function formDari(b) {
  return {
    nama: b.nama, kategori: b.kategori || '', satuan: b.satuan || '',
    harga_jual: String(b.harga_jual), harga_modal: String(b.harga_modal),
    stok: String(b.stok), batas_minimum: String(b.batas_minimum),
  }
}

const rapikan = (t) => String(t ?? '').replace(/\s+/g, ' ').trim()

function cekAngka(teks, maks, kosongPesan) {
  if (String(teks ?? '').trim() === '') return kosongPesan
  const n = bacaAngka(teks)
  if (n === null) return 'Isi dengan angka bulat saja, tanpa titik atau koma'
  if (n > maks) return 'Angkanya terlalu besar'
  return ''
}

const kosong = (t) => String(t ?? '').trim() === ''

// Mengembalikan { kolom: pesan } hanya untuk kolom yang salah. Objek kosong berarti valid.
// baru = true (formulir Tambah barang): yang wajib hanya nama dan harga jual. Satuan kosong dianggap 'pcs',
// sedangkan harga modal, stok, dan batas minimum yang kosong dianggap 0. Untuk barang yang sudah ada,
// semua kolom tetap wajib supaya kolom yang terhapus tidak diam-diam menjadi 0.
export function validasiBarang(f, baru = false) {
  const g = {}
  const nama = rapikan(f.nama)
  if (!nama) g.nama = 'Nama barang wajib diisi'
  else if (nama.length > BATAS.nama) g.nama = `Maksimal ${BATAS.nama} huruf`
  const satuan = rapikan(f.satuan)
  if (!satuan) {
    if (!baru) g.satuan = 'Satuan wajib diisi, misalnya pcs atau bungkus'
  } else if (satuan.length > BATAS.satuan) g.satuan = `Maksimal ${BATAS.satuan} huruf`
  if (rapikan(f.kategori).length > BATAS.kategori) g.kategori = `Maksimal ${BATAS.kategori} huruf`
  for (const [k, maks, kosongPesan, opsional] of [
    ['harga_jual', BATAS.uang, 'Harga jual wajib diisi', false],
    ['harga_modal', BATAS.uang, 'Harga modal wajib diisi', true],
    ['stok', BATAS.stok, 'Stok wajib diisi (isi 0 bila kosong)', true],
    ['batas_minimum', BATAS.minimum, 'Batas minimum wajib diisi (isi 0 bila tidak perlu)', true],
  ]) {
    if (baru && opsional && kosong(f[k])) continue
    const p = cekAngka(f[k], maks, kosongPesan)
    if (p) g[k] = p
  }
  return g
}

// Payload simpanBarang. stokLama hanya dikirim untuk barang yang sudah ada (cek koreksi stok di server).
// baru = true: kolom opsional yang kosong menjadi bawaannya (satuan 'pcs', modal/stok/batas 0).
export function keData({ id, form, aktif, stokLama, baru = false }) {
  const angka = (t) => (baru && kosong(t) ? 0 : bacaAngka(t))
  const d = {
    id,
    nama: rapikan(form.nama), kategori: rapikan(form.kategori),
    satuan: rapikan(form.satuan) || (baru ? SATUAN_BAWAAN : ''),
    harga_jual: bacaAngka(form.harga_jual), harga_modal: angka(form.harga_modal),
    stok: angka(form.stok), batas_minimum: angka(form.batas_minimum),
    aktif,
  }
  if (stokLama !== undefined) d.stokLama = stokLama
  return d
}

// Validasi barang masuk. Mengembalikan { jumlah?, harga_modal? } pesan galat.
export function validasiMasuk({ jumlah, harga_modal }) {
  const g = {}
  const j = cekAngka(jumlah, BATAS.masuk, 'Jumlah wajib diisi')
  if (j) g.jumlah = j
  else if (bacaAngka(jumlah) < 1) g.jumlah = 'Jumlah minimal 1'
  const m = cekAngka(harga_modal, BATAS.uang, 'Harga modal wajib diisi')
  if (m) g.harga_modal = m
  return g
}

// Stok setelah barang masuk, untuk pratinjau. null bila jumlah belum valid.
export function pratinjauStok(stok, jumlahTeks) {
  const j = bacaAngka(jumlahTeks)
  return j === null || j < 1 ? null : stok + j
}
