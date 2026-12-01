import { defineStore } from 'pinia'
import { MAKS_BARIS, batasiJumlah, jumlahBarang, tandaKeranjang, totalKeranjang } from '../lib/hitung'

export const useKeranjangStore = defineStore('keranjang', {
  state: () => ({ baris: {}, izinMinus: false, idTrx: '', tandaId: '' }),
  getters: {
    daftar: (s) => Object.values(s.baris),
    total() {
      return totalKeranjang(this.daftar)
    },
    jumlah() {
      return jumlahBarang(this.daftar)
    },
    kosong() {
      return this.daftar.length === 0
    },
  },
  actions: {
    jumlahDari(id) {
      return this.baris[id]?.jumlah || 0
    },
    penuh() {
      return this.daftar.length >= MAKS_BARIS
    },
    // Atur jumlah mutlak. 0 menghapus baris. Aturan stok dicek pemanggil, bukan di sini.
    atur(b, jumlah) {
      const n = batasiJumlah(jumlah)
      if (n === 0) {
        delete this.baris[b.id]
        return
      }
      this.baris[b.id] = { id: b.id, nama: b.nama, satuan: b.satuan, harga_jual: b.harga_jual, jumlah: n }
    },
    kosongkan() {
      this.baris = {}
      this.izinMinus = false
    },
    // Satu id per isi keranjang yang sama persis: gagal simpan lalu coba lagi memakai id yang sama,
    // sehingga server mengenali transaksi ganda. Isi berubah berarti id baru.
    idUntukBayar() {
      const tanda = tandaKeranjang(this.daftar)
      if (!this.idTrx || tanda !== this.tandaId) {
        this.idTrx = crypto.randomUUID()
        this.tandaId = tanda
      }
      return this.idTrx
    },
    selesai() {
      this.kosongkan()
      this.idTrx = ''
      this.tandaId = ''
    },
  },
})
