// Tugas latar belakang selama aplikasi terbuka: mengirim antrean dan menyegarkan salinan barang.
// Background Sync tidak diandalkan (iOS tidak mendukung): pemicunya aplikasi dibuka atau kembali ke depan, peristiwa
// `online`, timer, dan setiap penjualan baru.
import { watch } from 'vue'
import { useAntreanStore } from '../stores/antrean'
import { useAuthStore } from '../stores/auth'
import { useKoneksiStore } from '../stores/koneksi'
import { useProdukStore } from '../stores/produk'
import { useQrisStore } from '../stores/qris'
import { useShiftStore } from '../stores/shift'

const TIAP_KIRIM_MS = 30_000
const TIAP_SEGARKAN_MS = 120_000
const JEDA_MIN_SEGARKAN_MS = 20_000

export function mulaiLatar() {
  const auth = useAuthStore()
  const antrean = useAntreanStore()
  const koneksi = useKoneksiStore()
  const produk = useProdukStore()
  const qris = useQrisStore()
  const shift = useShiftStore()
  let segarTerakhir = 0

  const kirim = () => antrean.sinkron()
  const segarkan = () => {
    if (!auth.masuk || !koneksi.tersambung || document.hidden) return
    if (Date.now() - segarTerakhir < JEDA_MIN_SEGARKAN_MS) return
    segarTerakhir = Date.now()
    produk.muat()
  }

  const pewaktuKirim = setInterval(kirim, TIAP_KIRIM_MS)
  const pewaktuSegar = setInterval(segarkan, TIAP_SEGARKAN_MS)
  const saatTampil = () => {
    if (document.hidden) return
    kirim()
    segarkan()
  }
  const saatOnline = () => kirim()
  document.addEventListener('visibilitychange', saatTampil)
  window.addEventListener('online', saatOnline)

  const berhenti = watch(
    () => auth.masuk,
    (masuk) => {
      if (masuk) {
        antrean.butuhMasuk = false
        kirim()
      } else {
        produk.kosongkan()
        qris.kosongkan()
        shift.kosongkan()
      }
    },
  )

  return () => {
    clearInterval(pewaktuKirim)
    clearInterval(pewaktuSegar)
    document.removeEventListener('visibilitychange', saatTampil)
    window.removeEventListener('online', saatOnline)
    berhenti()
  }
}
