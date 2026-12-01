// Layar pembuka: logo dan nama, hanya saat aplikasi dibuka dari ikon (mode mandiri), sekali per sesi buka.
export const KUNCI_PEMBUKA = 'kp_pembuka'
export const DURASI_MS = 900 // tidak lebih dari 1 detik
export const DURASI_GERAK_KURANG_MS = 600 // prefers-reduced-motion: tanpa animasi, lebih singkat

export function modeMandiri(win = window) {
  return !!(win.matchMedia?.('(display-mode: standalone)').matches || win.navigator?.standalone === true)
}
export function kurangiGerak(win = window) {
  return !!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}
export function sudahDitampilkan(win = window) {
  try {
    return win.sessionStorage.getItem(KUNCI_PEMBUKA) === '1'
  } catch {
    return false
  }
}
export function tandaiDitampilkan(win = window) {
  try {
    win.sessionStorage.setItem(KUNCI_PEMBUKA, '1')
  } catch {
    /* penyimpanan dinonaktifkan: tidak apa-apa, paling banyak tampil lagi */
  }
}
// Perlu tampil bila dibuka dari ikon dan belum ditampilkan pada sesi buka ini.
export const perluPembuka = (win = window) => modeMandiri(win) && !sudahDitampilkan(win)
