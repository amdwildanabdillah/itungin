// Saran pasang aplikasi: "Nanti" diingat 7 hari di localStorage.
export const KUNCI_PASANG_NANTI = 'kp_pasang_nanti'
export const TUNDA_HARI = 7
const HARI_MS = 24 * 3600 * 1000

export function pasangDitunda(sekarangMs = Date.now(), penyimpanan = globalThis.localStorage) {
  try {
    const t = Number(penyimpanan.getItem(KUNCI_PASANG_NANTI))
    return t > 0 && sekarangMs - t < TUNDA_HARI * HARI_MS && sekarangMs >= t
  } catch {
    return false
  }
}
export function tundaPasang(sekarangMs = Date.now(), penyimpanan = globalThis.localStorage) {
  try {
    penyimpanan.setItem(KUNCI_PASANG_NANTI, String(sekarangMs))
  } catch {
    /* abaikan */
  }
}
// Kartu saran tampil bila ada yang bisa dipasang (prompt peramban atau iOS), belum terpasang, dan tidak sedang ditunda.
export const perluKartuPasang = ({ bisaPasang, petunjukIos, terpasang }, sekarangMs = Date.now(), penyimpanan) =>
  !terpasang && (bisaPasang || petunjukIos) && !pasangDitunda(sekarangMs, penyimpanan)
