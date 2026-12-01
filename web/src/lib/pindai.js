// Pemindai kamera (M9.3). Satu antarmuka, dua mesin:
//  - `BarcodeDetector` bawaan peramban bila ada dan mendukung formatnya (Chrome Android);
//  - pustaka cadangan (pindaiCadangan.js) yang dimuat malas lewat import() HANYA saat pemindai dibuka pertama kali
//    (terutama iPhone). Pustaka itu tidak masuk bundel awal dan tidak masuk precache (lihat vite.config.js).
// Modul ini tidak menyentuh server: pemindaian murni di perangkat.

export const FORMAT_PINDAI = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code']
// Format barang eceran yang wajib didukung mesin bawaan; bila kurang, pindah ke pustaka cadangan.
const WAJIB_BAWAAN = ['ean_13', 'ean_8', 'upc_a', 'code_128', 'code_39', 'itf']
export const JEDA_PINDAI_MS = 125 // sekitar 8 kali per detik
export const ABAIKAN_KODE_MS = 1500

// Kode yang sama diabaikan selama 1,5 detik sejak terakhir terlihat (kode yang terus ditahan di depan kamera tidak
// menambah barang berulang; untuk menambah lagi, jauhkan sebentar lalu arahkan kembali).
export function penyaringKode(abaikan = ABAIKAN_KODE_MS, sekarang = () => Date.now()) {
  const terakhir = new Map()
  return (kode) => {
    const t = sekarang()
    const p = terakhir.get(kode)
    terakhir.set(kode, t)
    return p === undefined || t - p >= abaikan
  }
}

const galatJenis = (jenis, pesan) => Object.assign(new Error(pesan), { jenis })

// Mesin bawaan bila ada dan lengkap, selain itu pustaka cadangan. `muat` bisa diganti di tes.
export async function pilihMesin({ BD = globalThis.BarcodeDetector, muat = () => import('./pindaiCadangan.js') } = {}) {
  if (BD) {
    try {
      const didukung = await BD.getSupportedFormats()
      if (WAJIB_BAWAAN.every((f) => didukung.includes(f))) {
        const detektor = new BD({ formats: FORMAT_PINDAI.filter((f) => didukung.includes(f)) })
        return { nama: 'bawaan', deteksi: async (video) => (await detektor.detect(video)).map((r) => r.rawValue).filter(Boolean) }
      }
    } catch {
      /* mesin bawaan tidak bisa dipakai: lanjut ke cadangan */
    }
  }
  let m
  try {
    m = await muat()
  } catch {
    throw galatJenis('mesin', 'Mesin pemindai belum bisa dimuat. Sambungkan internet sekali, atau ketik kodenya.')
  }
  return { nama: 'cadangan', deteksi: await m.buatDeteksi() }
}

/**
 * Mulai memindai. Mengembalikan segera { siap, berhenti, lampu }:
 *  - siap: Promise yang selesai ({ mesin }) setelah kamera dan mesin siap, atau ditolak dengan galat ber-`jenis`
 *    ('izin' | 'tak-ada' | 'kamera' | 'mesin');
 *  - berhenti(): mematikan kamera dan putaran (aman dipanggil kapan saja, termasuk sebelum `siap` selesai);
 *  - lampu: { ada, atur(hidup) } setelah siap.
 * Aliran kamera juga dimatikan sendiri saat tab disembunyikan atau aplikasi masuk latar (lalu `saatBerhenti('latar')`).
 */
export function mulaiPindai({
  video,
  saatKode,
  saatBerhenti = () => {},
  jeda = () => false,
  media = globalThis.navigator?.mediaDevices,
  pilih = pilihMesin,
  penyaring = penyaringKode(),
  tunda = (f, ms) => setTimeout(f, ms),
  batalTunda = (t) => clearTimeout(t),
  dokumen = globalThis.document,
  jedaMs = JEDA_PINDAI_MS,
}) {
  let selesai = false
  let aliran = null
  let pewaktu = null
  const lampu = { ada: false, atur: async () => false }

  const matikan = () => {
    selesai = true
    if (pewaktu !== null) batalTunda(pewaktu)
    pewaktu = null
    dokumen?.removeEventListener?.('visibilitychange', saatTersembunyi)
    globalThis.removeEventListener?.('pagehide', saatLatar)
    aliran?.getTracks().forEach((t) => t.stop())
    aliran = null
    if (video) {
      try {
        video.pause?.()
        video.srcObject = null
      } catch {
        /* elemen sudah dilepas */
      }
    }
  }
  const saatLatar = () => {
    if (selesai) return
    matikan()
    saatBerhenti('latar')
  }
  const saatTersembunyi = () => {
    if (dokumen?.visibilityState === 'hidden') saatLatar()
  }

  const siap = (async () => {
    if (!media?.getUserMedia) throw galatJenis('tak-ada', 'Kamera tidak tersedia di perangkat ini. Ketik kodenya.')
    let s
    try {
      s = await media.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
    } catch (e) {
      const nama = e?.name || ''
      if (nama === 'NotAllowedError' || nama === 'SecurityError') throw galatJenis('izin', 'Izin kamera ditolak. Izinkan kamera di pengaturan peramban, atau ketik kodenya.')
      if (nama === 'NotFoundError' || nama === 'OverconstrainedError') throw galatJenis('tak-ada', 'Kamera tidak ditemukan. Ketik kodenya.')
      throw galatJenis('kamera', 'Kamera tidak bisa dibuka. Ketik kodenya.')
    }
    if (selesai) {
      s.getTracks().forEach((t) => t.stop()) // lembar sudah ditutup selagi menunggu izin
      return { mesin: '' }
    }
    aliran = s
    let mesin
    try {
      mesin = await pilih()
    } catch (e) {
      matikan()
      throw e
    }
    if (selesai) return { mesin: mesin.nama }
    const trek = s.getVideoTracks?.()[0]
    if (trek?.getCapabilities?.().torch) {
      lampu.ada = true
      lampu.atur = async (hidup) => {
        try {
          await trek.applyConstraints({ advanced: [{ torch: !!hidup }] })
          return true
        } catch {
          return false
        }
      }
    }
    video.srcObject = s
    video.setAttribute?.('playsinline', 'true') // iOS: tanpa ini video membuka layar penuh
    video.muted = true
    try {
      await video.play()
    } catch {
      /* putar otomatis ditunda peramban; kamera tetap menyala */
    }
    dokumen?.addEventListener?.('visibilitychange', saatTersembunyi)
    globalThis.addEventListener?.('pagehide', saatLatar)
    const putar = async () => {
      if (selesai) return
      if (!jeda() && video.readyState >= 2) {
        try {
          for (const kode of await mesin.deteksi(video)) if (!selesai && penyaring(kode)) saatKode(kode)
        } catch {
          /* satu bingkai gagal dibaca: coba bingkai berikutnya */
        }
      }
      if (!selesai) pewaktu = tunda(putar, jedaMs)
    }
    pewaktu = tunda(putar, jedaMs)
    return { mesin: mesin.nama }
  })()

  return { siap, berhenti: matikan, lampu }
}

// Bunyi pendek tanda kode terbaca (WebAudio, tanpa berkas). Diam bila peramban menolak atau tidak punya AudioContext.
let konteks
export function bunyiBip() {
  try {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!AC) return
    konteks ||= new AC()
    const o = konteks.createOscillator()
    const g = konteks.createGain()
    o.frequency.value = 1500
    g.gain.value = 0.08
    o.connect(g)
    g.connect(konteks.destination)
    o.start()
    o.stop(konteks.currentTime + 0.08)
  } catch {
    /* bunyi hanya pelengkap */
  }
}
