<script setup>
import { onMounted, ref } from 'vue'
import { PhImage, PhQrCode, PhUploadSimple, PhWarning } from '@phosphor-icons/vue'
import { useAuthStore } from '../stores/auth'
import { useQrisStore } from '../stores/qris'
import { formatUkuran } from '../lib/qris'
import { perkecilGambar } from '../lib/qrisGambar'
import { tanggalJamDari } from '../lib/tanggal'
import Konfirmasi from './Konfirmasi.vue'
import Tombol from './Tombol.vue'

const emit = defineEmits(['pesan'])
const auth = useAuthStore()
const qris = useQrisStore()

const berkas = ref(null)
const proses = ref(false)
const hasil = ref(null) // { dataUrl, byte, lebar, tinggi }
const galat = ref('')
const sibuk = ref(false)
const tanyaGanti = ref(false)
const tanyaHapus = ref(false)

onMounted(() => {
  if (!qris.sudahMuat) qris.muat()
})

async function pilihBerkas(e) {
  const file = e.target.files?.[0]
  e.target.value = '' // boleh memilih berkas yang sama lagi
  if (!file) return
  galat.value = ''
  hasil.value = null
  proses.value = true
  try {
    hasil.value = await perkecilGambar(file)
  } catch (err) {
    galat.value = err.message || 'Gambar tidak bisa diproses'
  } finally {
    proses.value = false
  }
}

function mintaSimpan() {
  if (!hasil.value || sibuk.value) return
  if (qris.ada) tanyaGanti.value = true
  else simpan()
}

async function simpan() {
  sibuk.value = true
  galat.value = ''
  const r = await auth.kirim('simpanQris', { gambar: hasil.value.dataUrl })
  sibuk.value = false
  tanyaGanti.value = false
  if (!r.ok) {
    galat.value = r.galat || 'Gagal menyimpan QRIS. Coba lagi.'
    return
  }
  hasil.value = null
  await qris.muat()
  emit('pesan', 'QRIS disimpan. Kasir langsung melihatnya di layar bayar.')
}

async function hapus() {
  sibuk.value = true
  const r = await auth.kirim('hapusQris')
  sibuk.value = false
  tanyaHapus.value = false
  if (!r.ok) {
    emit('pesan', r.galat || 'Gagal menghapus QRIS.')
    return
  }
  qris.kosongkan()
  emit('pesan', 'QRIS dihapus. Pilihan QRIS hilang dari layar bayar.')
}
</script>

<template>
  <section class="rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-qris">
    <h2 id="judul-qris" class="font-judul text-xl font-bold">QRIS</h2>
    <p class="mt-1 text-sm text-muted">
      Unggah gambar QRIS statis tokomu. Kasir menampilkannya saat pelanggan membayar dengan QRIS. Sistem tidak bisa memeriksa apakah
      uangnya masuk, jadi kasir menekan "Sudah masuk" setelah melihatnya sendiri di aplikasi pembayaran.
    </p>

    <div class="mt-3 flex items-start gap-3 rounded-tombol bg-paper p-3">
      <img v-if="qris.ada" :src="qris.gambar" alt="Pratinjau QRIS yang tersimpan" class="h-24 w-24 shrink-0 rounded-tombol bg-white object-contain" />
      <span v-else class="flex h-24 w-24 shrink-0 items-center justify-center rounded-tombol bg-white text-muted"><PhQrCode :size="40" aria-hidden="true" /></span>
      <div class="min-w-0 text-sm">
        <p class="font-medium">{{ qris.ada ? 'QRIS aktif' : 'QRIS belum diatur' }}</p>
        <p v-if="qris.ada && qris.diperbarui" class="text-muted">Diperbarui {{ tanggalJamDari(qris.diperbarui) }}</p>
        <p v-if="!qris.ada" class="text-muted">Pilihan QRIS belum muncul di layar bayar.</p>
      </div>
    </div>

    <label class="mt-3 flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-tombol border border-ink bg-white px-5 font-bold">
      <PhUploadSimple :size="22" aria-hidden="true" />{{ qris.ada ? 'Ganti gambar QRIS' : 'Pilih gambar QRIS' }}
      <input ref="berkas" type="file" accept="image/*" class="sr-only" :disabled="proses || sibuk" @change="pilihBerkas" />
    </label>
    <p class="mt-1 text-xs text-muted">Sebaiknya gambar hanya berisi kode QR (potong bagian lain). Gambar diperkecil otomatis sampai sekitar 45 KB.</p>

    <p v-if="proses" class="mt-3 text-sm text-muted" aria-live="polite">Memperkecil gambar…</p>
    <div v-if="galat" class="mt-3 rounded-tombol border border-bad p-3 text-bad" role="alert">
      <p class="flex items-start gap-2 font-medium"><PhWarning :size="22" class="mt-0.5 shrink-0" aria-hidden="true" />{{ galat }}</p>
    </div>

    <div v-if="hasil" class="mt-3 rounded-tombol border border-line p-3">
      <p class="flex items-center gap-2 text-sm font-medium"><PhImage :size="18" aria-hidden="true" />Pratinjau gambar baru</p>
      <img :src="hasil.dataUrl" alt="Pratinjau gambar QRIS baru" class="mx-auto mt-2 aspect-square w-full max-w-[240px] rounded-tombol bg-white object-contain" />
      <p class="angka mt-1 text-center text-xs text-muted">{{ hasil.lebar }} × {{ hasil.tinggi }} px · {{ formatUkuran(hasil.byte) }}</p>
      <p class="mt-2 text-sm">Pindai gambar ini dengan aplikasi pembayaranmu sebelum menyimpannya, dan pastikan nama tokonya benar.</p>
      <Tombol class="mt-3 w-full" :disabled="sibuk" @click="mintaSimpan">{{ sibuk ? 'Menyimpan…' : 'Simpan QRIS' }}</Tombol>
    </div>

    <Tombol v-if="qris.ada" class="mt-3 w-full" varian="kedua" :disabled="sibuk" @click="tanyaHapus = true">Hapus QRIS</Tombol>

    <Konfirmasi
      :buka="tanyaGanti"
      judul="Ganti QRIS?"
      pesan="Pembayaran QRIS berikutnya memakai gambar baru ini. Pastikan gambarnya milikmu dan sudah kamu pindai, karena pembayaran pelanggan akan masuk ke sana."
      label-ya="Ganti QRIS"
      :sibuk="sibuk"
      @ya="simpan"
      @batal="tanyaGanti = false"
    />
    <Konfirmasi
      :buka="tanyaHapus"
      judul="Hapus QRIS?"
      pesan="Pilihan QRIS hilang dari layar bayar sampai kamu mengunggah gambar lagi. Transaksi QRIS yang sudah tercatat tidak berubah."
      label-ya="Hapus"
      bahaya
      :sibuk="sibuk"
      @ya="hapus"
      @batal="tanyaHapus = false"
    />
  </section>
</template>
