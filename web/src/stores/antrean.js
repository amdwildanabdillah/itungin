import { defineStore } from 'pinia'
import { panggil } from '../lib/api'
import { STATUS, ringkasAntrean, tertundaUntukShift } from '../lib/antrean'
import { penyimpanan, persisten, siapkanGudang } from '../lib/gudang'
import { AWALAN } from '../lib/simpanLokal'
import { buatSinkron } from '../lib/sinkron'
import { useAuthStore } from './auth'
import { useProdukStore } from './produk'

// Antrean penjualan di HP. Setiap penjualan ditulis ke sini lebih dulu (layar langsung sukses), lalu dikirim di latar belakang.
export const useAntreanStore = defineStore('antrean', {
  state: () => ({
    entri: [], // cermin isi penyimpanan lokal
    nomorSelesai: {}, // id -> nomor transaksi, untuk layar sukses yang masih terbuka (hanya selama aplikasi hidup)
    butuhMasuk: false,
    sedangMengirim: false,
    siap: false,
  }),
  getters: {
    ringkas() {
      return ringkasAntrean(this.entri, useAuthStore().id)
    },
    milikku() {
      const id = useAuthStore().id
      return this.entri.filter((e) => e.akun_id === id)
    },
    untukShift: (s) => (shiftId) => tertundaUntukShift(s.entri, shiftId),
    cari: (s) => (id) => s.entri.find((e) => e.id === id),
  },
  actions: {
    async muat() {
      await siapkanGudang()
      this.entri = await penyimpanan.semua(AWALAN.antrean)
      this.siap = true
    },
    ubahCermin(e) {
      const i = this.entri.findIndex((x) => x.id === e.id)
      if (i >= 0) this.entri[i] = e
      else this.entri.push(e)
    },
    // Menulis penjualan ke antrean. Melempar galat bila penyimpanan di HP tidak tersedia (pemanggil memakai jalur langsung).
    async tambah(entri) {
      await siapkanGudang()
      if (!persisten) throw new Error('Penyimpanan di HP tidak tersedia')
      await penyimpanan.simpan(AWALAN.antrean + entri.id, entri)
      this.ubahCermin(entri)
      try {
        navigator.storage?.persist?.() // minta agar antrean tidak dibuang peramban saat ruang sempit
      } catch {
        /* abaikan */
      }
      this.sinkron()
    },
    // Satu putaran pengiriman. Aman dipanggil kapan saja; hanya satu yang berjalan (juga antar tab).
    async sinkron() {
      const auth = useAuthStore()
      if (!this.siap || !auth.masuk) return
      const produk = useProdukStore()
      const sinkron = buatSinkron({
        penyimpanan,
        kirim: (permintaan) => panggil('buatTransaksi', permintaan, auth.token),
        akunId: () => auth.id,
        saatUbah: (e) => this.ubahCermin(e),
        saatSukses: (e, data) => {
          this.entri = this.entri.filter((x) => x.id !== e.id)
          this.nomorSelesai[e.id] = data.transaksi.nomor
          produk.terapkanStok(data.stok || {})
        },
        saatToken: () => (this.butuhMasuk = true),
      })
      this.sedangMengirim = true
      try {
        const putar = () => sinkron.jalankan()
        if (typeof navigator !== 'undefined' && navigator.locks?.request) {
          await navigator.locks.request('kp-sinkron', { ifAvailable: true }, async (kunci) => {
            if (kunci) await putar()
          })
        } else {
          await putar()
        }
      } finally {
        this.sedangMengirim = false
        this.entri = await penyimpanan.semua(AWALAN.antrean) // selaraskan dengan tab lain
      }
    },
    // Coba lagi penjualan yang ditolak (misalnya setelah pemilik mengoreksi stok).
    async kirimUlang(id) {
      const e = this.cari(id)
      if (!e) return
      const baru = { ...e, status: STATUS.MENUNGGU, percobaan: 0, coba_lagi_ms: 0, galat: '', kode: '' }
      await penyimpanan.simpan(AWALAN.antrean + id, baru)
      this.ubahCermin(baru)
      this.sinkron()
    },
    // Membuang penjualan dari antrean (selalu dengan konfirmasi di layar). Tidak ada pembuangan otomatis.
    async buang(id) {
      await penyimpanan.hapus(AWALAN.antrean + id)
      this.entri = this.entri.filter((x) => x.id !== id)
    },
  },
})
