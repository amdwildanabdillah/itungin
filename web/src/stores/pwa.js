import { defineStore } from 'pinia'

// Pemasangan ke layar utama, pembaruan versi, dan galat memuat halaman.
let perbaruiSW = null
let tawaranPasang = null

export const usePwaStore = defineStore('pwa', {
  state: () => ({ perluMuatUlang: false, galatMuat: false, bisaPasang: false, terpasang: false, petunjukIos: false }),
  actions: {
    daftar(fungsiPerbarui) {
      perbaruiSW = fungsiPerbarui
    },
    tandaiPerluMuatUlang() {
      this.perluMuatUlang = true
    },
    tandaiGalatMuat() {
      this.galatMuat = true
    },
    // Dipanggil saat pengguna menekan "Muat ulang": service worker baru diaktifkan dan halaman dimuat ulang.
    async terapkan() {
      if (perbaruiSW) await perbaruiSW(true)
      else location.reload()
    },
    mulai() {
      const ua = navigator.userAgent || ''
      const mandiri = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true
      this.terpasang = !!mandiri
      this.petunjukIos = /iphone|ipad|ipod/i.test(ua) && !mandiri
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault()
        tawaranPasang = e
        this.bisaPasang = true
      })
      window.addEventListener('appinstalled', () => {
        this.terpasang = true
        this.bisaPasang = false
        tawaranPasang = null
      })
    },
    async pasang() {
      if (!tawaranPasang) return
      tawaranPasang.prompt()
      await tawaranPasang.userChoice
      tawaranPasang = null
      this.bisaPasang = false
    },
  },
})
