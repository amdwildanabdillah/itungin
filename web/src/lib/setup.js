// Formulir setup pertama kali. Aturan sama dengan server (Pasang.gs); server tetap yang memutuskan.
import { pesanPinBaru } from './kasir'

export const JENIS_USAHA = [
  { id: 'toko', nama: 'Toko', ket: 'Toko kelontong atau warung: sembako, mi, minuman. 13 barang contoh.' },
  { id: 'warkop', nama: 'Warkop', ket: 'Warung kopi: kopi, teh, mi, gorengan. 14 barang contoh.' },
  { id: 'kosong', nama: 'Mulai kosong', ket: 'Tanpa barang contoh. Kamu isi barangnya sendiri.' },
]
export const BATAS_SETUP = { nama: 60, email: 100, kode: 8 }

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const rapikan = (t) => String(t ?? '').replace(/\s+/g, ' ').trim()

// Kode setup: huruf dan angka saja, huruf besar. Tanda hubung atau spasi hasil menempel dibuang.
export const rapikanKode = (t) => String(t ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, BATAS_SETUP.kode)

// f = { kode, nama_usaha, jenis, email, pin_pemilik, ulang_pemilik, pin_kasir, ulang_kasir }
// Mengembalikan { kolom: pesan }. Objek kosong = valid.
export function validasiSetup(f) {
  const g = {}
  if (rapikanKode(f.kode).length !== BATAS_SETUP.kode) g.kode = `Kode setup ${BATAS_SETUP.kode} karakter, dari editor skrip`
  const nama = rapikan(f.nama_usaha)
  if (!nama) g.nama_usaha = 'Nama usaha wajib diisi'
  else if (nama.length > BATAS_SETUP.nama) g.nama_usaha = `Maksimal ${BATAS_SETUP.nama} huruf`
  if (!JENIS_USAHA.some((j) => j.id === f.jenis)) g.jenis = 'Pilih salah satu jenis usaha'
  const email = String(f.email ?? '').trim()
  if (!email || email.length > BATAS_SETUP.email || !RE_EMAIL.test(email)) g.email = 'Isi alamat email yang benar, misalnya nama@gmail.com'
  const pp = pesanPinBaru(f.pin_pemilik ?? '', f.ulang_pemilik)
  if (pp) g[pp === 'Kedua PIN tidak sama' ? 'ulang_pemilik' : 'pin_pemilik'] = pp
  const pk = pesanPinBaru(f.pin_kasir ?? '', f.ulang_kasir)
  if (pk) g[pk === 'Kedua PIN tidak sama' ? 'ulang_kasir' : 'pin_kasir'] = pk
  else if (!g.pin_pemilik && f.pin_kasir === f.pin_pemilik) g.pin_kasir = 'PIN kasir harus berbeda dari PIN pemilik'
  return g
}

// Isi permintaan `setupAwal` (tanpa kolom "ulangi PIN", yang hanya untuk layar).
export function isiSetup(f) {
  return {
    kode: rapikanKode(f.kode),
    nama_usaha: rapikan(f.nama_usaha),
    jenis: f.jenis,
    email: String(f.email ?? '').trim(),
    pin_pemilik: f.pin_pemilik,
    pin_kasir: f.pin_kasir,
  }
}
