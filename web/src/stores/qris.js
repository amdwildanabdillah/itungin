import { defineStore } from 'pinia'
import { penyimpanan, siapkanGudang } from '../lib/gudang'
import { AWALAN } from '../lib/simpanLokal'
import { useAuthStore } from './auth'

// Gambar QRIS (data URL) dimuat sekali per sesi lalu dipakai oleh dialog Bayar dan halaman Pengaturan.
export const useQrisStore = defineStore('qris', {
  state: () => ({ ada: false, gambar: '', diperbarui: '', memuat: false, sudahMuat: false, galat: '' }),
  actions: {
    async muat() {
      const auth = useAuthStore()
      if (!this.sudahMuat) {
        try {
          await siapkanGudang()
          const salinan = await penyimpanan.ambil(AWALAN.qris)
          if (salinan?.ada) {
            this.ada = true
            this.gambar = salinan.gambar
            this.diperbarui = salinan.diperbarui || ''
            this.sudahMuat = true
          }
        } catch {
          /* tanpa salinan */
        }
      }
      this.memuat = true
      const r = await auth.kirim('ambilQris')
      this.memuat = false
      if (r.ok) {
        this.ada = !!r.data.ada
        this.gambar = r.data.ada ? r.data.gambar : ''
        this.diperbarui = r.data.ada ? r.data.diperbarui || '' : ''
        this.sudahMuat = true
        this.galat = ''
        if (this.ada) penyimpanan.simpan(AWALAN.qris, { ada: true, gambar: this.gambar, diperbarui: this.diperbarui }).catch(() => {})
        else penyimpanan.hapus(AWALAN.qris).catch(() => {})
      } else {
        this.galat = r.galat
      }
      return r.ok
    },
    kosongkan() {
      this.ada = false
      this.gambar = ''
      this.diperbarui = ''
      this.sudahMuat = false
      penyimpanan.hapus(AWALAN.qris).catch(() => {})
    },
  },
})
