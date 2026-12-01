import { defineStore } from 'pinia'
import { panggil } from '../lib/api'
import { bacaSesi, bentukSesi } from '../lib/sesi'
import { penyimpanan } from '../lib/gudang'

const KUNCI = 'kp_sesi'
const KUNCI_TERAKHIR = 'kp_pengguna_terakhir' // hanya id akun (bukan PIN atau token): supaya nama terakhir terpilih di perangkat ini

// Sesi disimpan di localStorage (bukan sessionStorage) supaya aplikasi yang dimatikan sistem tetap bisa dibuka saat
// sinyal putus; berlaku sampai umur token habis, dan tombol Keluar menghapusnya.
function muat() {
  let teks = null
  try {
    teks = localStorage.getItem(KUNCI)
  } catch {
    /* penyimpanan dinonaktifkan */
  }
  const s = bacaSesi(teks)
  if (!s.token && teks) {
    try {
      localStorage.removeItem(KUNCI)
    } catch {
      /* abaikan */
    }
  }
  return s
}

export function penggunaTerakhir() {
  try {
    return localStorage.getItem(KUNCI_TERAKHIR) || ''
  } catch {
    return ''
  }
}

export const useAuthStore = defineStore('auth', {
  state: () => ({ batasDemoMs: 0, token: muat().token || '', peran: muat().peran || '', id: muat().id || '', nama: muat().nama || '' }),
  getters: {
    masuk: (s) => !!s.token && !!s.peran,
    pemilik: (s) => s.peran === 'pemilik',
  },
  actions: {
    // Daftar nama untuk layar Masuk. Dipanggil tanpa token.
    async daftarPengguna() {
      return panggil('daftarPengguna', {})
    },
    // Menyimpan sesi hasil `masuk` atau `setupAwal` (bentuk jawabannya sama).
    terapkanSesi(data) {
      this.token = data.token
      this.peran = data.peran
      this.id = data.id
      this.nama = data.nama
      try {
        localStorage.setItem(KUNCI, JSON.stringify(bentukSesi(data)))
        localStorage.setItem(KUNCI_TERAKHIR, data.id)
      } catch {
        /* penyimpanan dinonaktifkan: tidak apa-apa */
      }
    },
    // PIN hanya lewat argumen ini: tidak disimpan di state, storage, atau log.
    async masukDenganPin(id, pin) {
      const r = await panggil('masuk', { id, pin })
      if (r.ok) this.terapkanSesi(r.data)
      return r
    },
    // Mode demo: masuk tanpa PIN sebagai Pemilik atau Kasir, dengan data contoh toko atau warkop.
    async masukDemo(jenis, peran) {
      const r = await panggil('masukDemo', { jenis, peran })
      if (r.ok) this.terapkanSesi(r.data)
      return r
    },
    // Pemasangan pertama kali (tanpa token). Berhasil = langsung masuk sebagai Pemilik.
    async setupAwal(isian) {
      const r = await panggil('setupAwal', isian)
      if (r.ok) this.terapkanSesi(r.data)
      return r
    },
    // Panggilan ke server dengan token sesi. Sesi habis ditangani di sini.
    async kirim(aksi, data = {}) {
      const r = await panggil(aksi, data, this.token)
      this.sesiHabis(r)
      if (r.data?.kode === 'batasDemo') this.batasDemoMs = Date.now() // pita demo menampilkan pesan batas tercapai
      return r
    },
    // Token kedaluwarsa atau ditolak server: bersihkan sesi dan kembali ke halaman masuk.
    sesiHabis(r) {
      if (r.ok || r.galat !== 'Tidak berhak') return false
      this.keluar()
      import('../router').then(({ default: router }) => router.replace('/masuk'))
      return true
    },
    keluar() {
      this.token = ''
      this.peran = ''
      this.id = ''
      this.nama = ''
      try {
        localStorage.removeItem(KUNCI)
      } catch {
        /* abaikan */
      }
      // Salinan data (barang, QRIS, shift) dihapus; ANTREAN penjualan tidak: itu penjualan nyata yang belum terkirim.
      penyimpanan.hapusAwalan('cache:').catch(() => {})
    },
  },
})
