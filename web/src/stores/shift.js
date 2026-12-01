import { defineStore } from 'pinia'
import { penyimpanan, siapkanGudang } from '../lib/gudang'
import { AWALAN } from '../lib/simpanLokal'
import { useAuthStore } from './auth'

// Shift terbuka milik akun yang masuk. Dimuat ringan (tanpa angka berjalan) supaya halaman Kasir tetap cepat.
export const useShiftStore = defineStore('shift', {
  state: () => ({ aktif: null, memuat: false, sudahMuat: false, galat: '', dariSalinan: false }),
  actions: {
    // Saat server tidak terjangkau, shift terakhir yang diketahui dipakai (penjualan offline butuh id shift).
    async muat() {
      const auth = useAuthStore()
      this.memuat = true
      const r = await auth.kirim('shiftSaya')
      this.memuat = false
      if (r.ok) {
        this.aktif = r.data.shift
        this.sudahMuat = true
        this.dariSalinan = false
        this.galat = ''
        this.simpanSalinan()
        return true
      }
      this.galat = r.galat
      if (r.jaringan && !this.sudahMuat) {
        try {
          await siapkanGudang()
          const salinan = await penyimpanan.ambil(AWALAN.shift + auth.id)
          if (salinan?.shift) {
            this.aktif = salinan.shift
            this.sudahMuat = true
            this.dariSalinan = true
          }
        } catch {
          /* tanpa salinan */
        }
      }
      return false
    },
    simpanSalinan() {
      const auth = useAuthStore()
      if (!auth.id) return
      if (this.aktif) penyimpanan.simpan(AWALAN.shift + auth.id, { shift: this.aktif }).catch(() => {})
      else penyimpanan.hapus(AWALAN.shift + auth.id).catch(() => {})
    },
    atur(shift) {
      this.aktif = shift
      this.sudahMuat = true
      this.dariSalinan = false
      this.simpanSalinan()
    },
    kosongkan() {
      this.aktif = null
      this.sudahMuat = false
      this.dariSalinan = false
    },
  },
})
