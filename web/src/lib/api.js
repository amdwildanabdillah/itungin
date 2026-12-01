// POST teks JSON ke Apps Script (text/plain menghindari preflight CORS).
// Mengembalikan { ok, data, galat, ms, jaringan, kodeJaringan }; ms = waktu respons dari sisi web.
// jaringan = true bila tidak ada jawaban sama sekali (putus atau macet melewati batas waktu).
// Isi permintaan (PIN, token) tidak pernah dimasukkan ke pesan galat atau log.
const URL_API = import.meta.env.VITE_API_URL

export const BATAS_MS_BIASA = 20000

// Pemantau koneksi: dipasang oleh store koneksi supaya api.js tidak bergantung pada Vue atau Pinia.
let pemantau = { sukses() {}, gagal() {} }
export function aturPemantau(p) {
  pemantau = { sukses() {}, gagal() {}, ...p }
}

export async function panggil(aksi, data = {}, token = '', { batasMs = BATAS_MS_BIASA } = {}) {
  const mulai = performance.now()
  const ms = () => Math.round(performance.now() - mulai)
  const kontrol = typeof AbortController === 'function' ? new AbortController() : null
  const pewaktu = kontrol ? setTimeout(() => kontrol.abort(), batasMs) : null
  try {
    const res = await fetch(URL_API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ aksi, token, data }),
      signal: kontrol?.signal,
    })
    let json
    try {
      json = await res.json()
    } catch {
      // Server menjawab tetapi bukan JSON (halaman galat Google, kuota habis): ada jawaban, jadi bukan "tidak ada koneksi".
      pemantau.sukses()
      return { ok: false, data: null, galat: 'Server memberi jawaban yang tidak dikenal. Coba lagi.', ms: ms(), jaringan: false, kodeJaringan: 'balasan' }
    }
    pemantau.sukses()
    return { ...json, ms: ms(), jaringan: false }
  } catch (e) {
    pemantau.gagal()
    const macet = e?.name === 'AbortError'
    return {
      ok: false,
      data: null,
      galat: macet ? 'Server terlalu lama menjawab. Coba lagi.' : 'Tidak ada koneksi. Coba lagi.',
      ms: ms(),
      jaringan: true,
      kodeJaringan: macet ? 'macet' : 'putus',
    }
  } finally {
    if (pewaktu) clearTimeout(pewaktu)
  }
}
