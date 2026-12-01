// Formulir Pengaturan (bagian otomasi). Aturan sama dengan server (Pengaturan.gs).
export const BATAS_PENGATURAN = { nama: 60, email: 100 }

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const RE_JAM = /^([01]\d|2[0-3]):[0-5]\d$/
const rapikan = (t) => String(t ?? '').replace(/\s+/g, ' ').trim()

export function formDariPengaturan(p) {
  return { nama_usaha: p.nama_usaha || '', email_pemilik: p.email_pemilik || '', jam_laporan: p.jam_laporan || '21:00' }
}

// Mengembalikan { kolom: pesan }. Objek kosong = valid. Email boleh kosong (artinya tidak ada email dikirim).
export function validasiPengaturan(f) {
  const g = {}
  const nama = rapikan(f.nama_usaha)
  if (!nama) g.nama_usaha = 'Nama usaha wajib diisi'
  else if (nama.length > BATAS_PENGATURAN.nama) g.nama_usaha = `Maksimal ${BATAS_PENGATURAN.nama} huruf`
  const email = String(f.email_pemilik ?? '').trim()
  if (email && (email.length > BATAS_PENGATURAN.email || !RE_EMAIL.test(email))) {
    g.email_pemilik = 'Alamat email tidak valid, misalnya nama@gmail.com'
  }
  if (!RE_JAM.test(String(f.jam_laporan ?? ''))) g.jam_laporan = 'Isi jam dengan format 21:00'
  return g
}

// Hanya kolom yang berubah dibandingkan data tersimpan, sudah dirapikan.
export function perubahanPengaturan(awal, f) {
  const baru = { nama_usaha: rapikan(f.nama_usaha), email_pemilik: String(f.email_pemilik ?? '').trim(), jam_laporan: f.jam_laporan }
  const d = {}
  for (const k of Object.keys(baru)) if (baru[k] !== (awal[k] ?? '')) d[k] = baru[k]
  return d
}
