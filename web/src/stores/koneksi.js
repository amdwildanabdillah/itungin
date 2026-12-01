import { defineStore } from 'pinia'
import { aturPemantau } from '../lib/api'

// Keadaan koneksi. "Tersambung" bila peramban mengaku online DAN permintaan terakhir ke server tidak gagal karena jaringan.
// Penjualan yang dicatat saat tidak tersambung ditandai `luring` (boleh membuat stok minus di server).
export const useKoneksiStore = defineStore('koneksi', {
  state: () => ({
    perangkatOnline: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
    gagalTerakhir: false,
    aktif: false,
  }),
  getters: {
    tersambung: (s) => s.perangkatOnline && !s.gagalTerakhir,
  },
  actions: {
    mulai() {
      if (this.aktif) return
      this.aktif = true
      window.addEventListener('online', () => (this.perangkatOnline = true))
      window.addEventListener('offline', () => (this.perangkatOnline = false))
      aturPemantau({
        sukses: () => {
          this.gagalTerakhir = false
          this.perangkatOnline = true
        },
        gagal: () => (this.gagalTerakhir = true),
      })
    },
    luringSekarang() {
      return !this.tersambung
    },
  },
})
