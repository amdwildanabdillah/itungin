import { defineStore } from 'pinia'
import { useAuthStore } from './auth'

// Daftar barang lengkap untuk pemilik: termasuk nonaktif dan harga modal.
export const useKelolaStore = defineStore('kelola', {
  state: () => ({ barang: [], memuat: false, sudahMuat: false, galat: '' }),
  getters: {
    aktif: (s) => s.barang.filter((b) => b.aktif),
    kategori: (s) => [...new Set(s.barang.map((b) => b.kategori).filter(Boolean))].sort((a, c) => a.localeCompare(c, 'id')),
  },
  actions: {
    cari(id) {
      return this.barang.find((b) => b.id === id)
    },
    async muat() {
      const auth = useAuthStore()
      this.memuat = true
      const r = await auth.kirim('ambilBarang', { semua: true })
      this.memuat = false
      if (r.ok) {
        this.barang = r.data.barang
        this.sudahMuat = true
        this.galat = ''
      } else {
        this.galat = r.galat
      }
      return r.ok
    },
    terapkan(b) {
      const i = this.barang.findIndex((x) => x.id === b.id)
      if (i >= 0) this.barang[i] = b
      else this.barang.push(b)
    },
    // Setelah barang masuk: stok dan harga modal terbaru dari server.
    terapkanMasuk(id, stok, harga_modal) {
      const b = this.cari(id)
      if (b) {
        b.stok = stok
        b.harga_modal = harga_modal
      }
    },
    terapkanStok(peta) {
      for (const b of this.barang) if (b.id in peta) b.stok = peta[b.id]
    },
  },
})
