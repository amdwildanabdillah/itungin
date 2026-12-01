import { defineStore } from 'pinia'
import { LANGKAH_TUR, tandaiTurSelesai, turSudahSelesai } from '../lib/tur'

export const useTurStore = defineStore('tur', {
  state: () => ({ terbuka: false, langkah: 0 }),
  getters: {
    jumlah: () => LANGKAH_TUR.length,
    adaLanjut: (s) => s.langkah < LANGKAH_TUR.length - 1,
  },
  actions: {
    // Dipanggil setelah masuk: hanya Pemilik, hanya bila tur belum pernah selesai atau dilewati di perangkat ini.
    periksaAwal(pemilik) {
      if (pemilik && !turSudahSelesai()) this.buka()
    },
    buka() {
      this.langkah = 0
      this.terbuka = true
    },
    lanjut() {
      if (this.adaLanjut) this.langkah++
      else this.selesai()
    },
    kembali() {
      if (this.langkah > 0) this.langkah--
    },
    // Lewati atau selesai: sama-sama menandai perangkat ini sudah melihat tur.
    selesai() {
      tandaiTurSelesai()
      this.terbuka = false
    },
  },
})
