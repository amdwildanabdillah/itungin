// Sesi login disimpan di HP selama umur token (6 jam di server) supaya aplikasi yang dimatikan sistem tetap bisa dibuka
// saat sinyal putus. Hanya token, peran, id, dan nama; PIN tidak pernah disimpan. Keluar menghapusnya.
export const UMUR_SESI_MS = 6 * 3600 * 1000 - 10 * 60 * 1000 // 10 menit lebih pendek dari umur token di server

export function bentukSesi(data, sekarangMs = Date.now()) {
  return { token: data.token, peran: data.peran, id: data.id, nama: data.nama, exp: sekarangMs + UMUR_SESI_MS }
}

// Mengembalikan sesi yang masih berlaku, atau {} bila kosong, rusak, atau kedaluwarsa.
export function bacaSesi(teks, sekarangMs = Date.now()) {
  if (!teks) return {}
  try {
    const s = JSON.parse(teks)
    if (!s || typeof s !== 'object' || !s.token || !s.peran || !s.id || typeof s.exp !== 'number') return {}
    return s.exp > sekarangMs ? s : {}
  } catch {
    return {}
  }
}
