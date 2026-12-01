import { defineStore } from 'pinia'
import { panggil } from '../lib/api'
import { stokDenganAntrean } from '../lib/antrean'
import { penyimpanan, siapkanGudang } from '../lib/gudang'
import { AWALAN } from '../lib/simpanLokal'
import { useAntreanStore } from './antrean'
import { useAuthStore } from './auth'

// Daftar barang untuk kasir. `dasar` = salinan server terakhir; `barang` = dasar dikurangi penjualan yang belum terkirim,
// jadi stok di layar langsung berkurang setelah penjualan walau server belum menjawab.
export const useProdukStore = defineStore('produk', {
  state: () => ({ dasar: [], memuat: false, sudahMuat: false, galat: '', diperbaruiMs: 0, dariSalinan: false }),
  getters: {
    barang(s) {
      return stokDenganAntrean(s.dasar, useAntreanStore().entri)
    },
  },
  actions: {
    cari(id) {
      return this.barang.find((b) => b.id === id)
    },
    // Stale-while-revalidate: tampil langsung dari salinan di HP, lalu diperbarui dari server di latar belakang.
    async muat() {
      const auth = useAuthStore()
      if (!this.sudahMuat) {
        try {
          await siapkanGudang()
          const salinan = await penyimpanan.ambil(AWALAN.barang)
          if (salinan?.barang?.length) {
            this.dasar = salinan.barang
            this.diperbaruiMs = salinan.ms
            this.dariSalinan = true
            this.sudahMuat = true
          }
        } catch {
          /* tanpa salinan: tunggu server */
        }
      }
      this.memuat = true
      const r = await panggil('ambilBarang', {}, auth.token)
      this.memuat = false
      if (auth.sesiHabis(r)) return false
      if (r.ok) {
        this.dasar = r.data.barang
        this.sudahMuat = true
        this.dariSalinan = false
        this.galat = ''
        this.diperbaruiMs = Date.now()
        penyimpanan.simpan(AWALAN.barang, { barang: this.dasar, ms: this.diperbaruiMs }).catch(() => {})
      } else {
        this.galat = r.galat
      }
      return r.ok
    },
    // peta = { id_barang: stokServerBaru } dari jawaban server (sesudah satu penjualan terkirim).
    terapkanStok(peta) {
      let ubah = false
      for (const b of this.dasar) {
        if (b.id in peta) {
          b.stok = peta[b.id]
          ubah = true
        }
      }
      if (ubah) penyimpanan.simpan(AWALAN.barang, { barang: this.dasar, ms: this.diperbaruiMs }).catch(() => {})
    },
    // Setelah kaitkanKode berhasil: salinan di HP (dan salinan offline) langsung mengenali kode itu.
    terapkanKode(id, kode) {
      const b = this.dasar.find((x) => x.id === id)
      if (!b) return
      b.kode = [...kode]
      penyimpanan.simpan(AWALAN.barang, { barang: this.dasar, ms: this.diperbaruiMs }).catch(() => {})
    },
    terapkanStokKurang(kurang) {
      for (const k of kurang) {
        const b = this.dasar.find((x) => x.id === k.id_barang)
        if (b) b.stok = k.stok
      }
    },
    kosongkan() {
      this.dasar = []
      this.sudahMuat = false
      this.dariSalinan = false
    },
  },
})
