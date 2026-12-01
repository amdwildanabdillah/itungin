<script setup>
import { computed, onMounted, ref } from 'vue'
import { PhKey, PhPencilSimple, PhUserCheck, PhUserMinus, PhUserPlus, PhWarning } from '@phosphor-icons/vue'
import { useAuthStore } from '../stores/auth'
import { BATAS_NAMA_KASIR, pesanNamaKasir, pesanPinBaru } from '../lib/kasir'
import LembarBawah from './LembarBawah.vue'
import KolomForm from './KolomForm.vue'
import Konfirmasi from './Konfirmasi.vue'
import Tombol from './Tombol.vue'

const emit = defineEmits(['pesan'])
const auth = useAuthStore()
const modeDemo = import.meta.env.VITE_MODE_DEMO === 'true'

const daftar = ref([])
const memuat = ref(true)
const galatMuat = ref('')

// Satu lembar untuk tiga keperluan: tambah, ubah nama, atur ulang PIN.
const lembar = ref(null) // { jenis: 'tambah' | 'nama' | 'pin', id, kasir? }
const idBaru = ref('') // id akun baru dibuat sekali per pembukaan lembar, dipakai ulang saat "Coba lagi"
const nama = ref('')
const pin = ref('')
const ulang = ref('')
const galat = ref({})
const galatServer = ref('')
const sibuk = ref(false)
const tanya = ref(null) // { kasir, aktif } konfirmasi menonaktifkan

async function muat() {
  memuat.value = true
  galatMuat.value = ''
  const r = await auth.kirim('daftarKasir')
  memuat.value = false
  if (r.ok) daftar.value = r.data.kasir
  else galatMuat.value = r.galat || 'Daftar kasir belum bisa dimuat.'
}
onMounted(muat)

const namaLain = computed(() => daftar.value.filter((k) => k.id !== lembar.value?.id).map((k) => k.nama))

function bukaLembar(jenis, kasir) {
  lembar.value = { jenis, id: kasir ? kasir.id : '' }
  idBaru.value = jenis === 'tambah' ? crypto.randomUUID() : ''
  nama.value = jenis === 'nama' ? kasir.nama : ''
  pin.value = ''
  ulang.value = ''
  galat.value = {}
  galatServer.value = ''
}
function tutupLembar() {
  if (!sibuk.value) lembar.value = null
}

const judulLembar = computed(() => {
  const l = lembar.value
  if (!l) return ''
  if (l.jenis === 'tambah') return 'Tambah kasir'
  const k = daftar.value.find((x) => x.id === l.id)
  return l.jenis === 'nama' ? 'Ubah nama' : `Atur ulang PIN ${k ? k.nama : ''}`
})

async function simpan() {
  if (sibuk.value || !lembar.value) return
  const l = lembar.value
  const g = {}
  if (l.jenis !== 'pin') {
    const p = pesanNamaKasir(nama.value, namaLain.value)
    if (p) g.nama = p
  }
  if (l.jenis !== 'nama') {
    const p = pesanPinBaru(pin.value, ulang.value, modeDemo)
    if (p) g[p === 'Kedua PIN tidak sama' ? 'ulang' : 'pin'] = p
  }
  galat.value = g
  if (Object.keys(g).length) return

  sibuk.value = true
  galatServer.value = ''
  let r
  if (l.jenis === 'tambah') r = await auth.kirim('simpanKasir', { id: idBaru.value, nama: nama.value, pin: pin.value })
  else if (l.jenis === 'nama') r = await auth.kirim('simpanKasir', { id: l.id, nama: nama.value })
  else r = await auth.kirim('resetPinKasir', { id: l.id, pin: pin.value })
  sibuk.value = false
  if (!r.ok) {
    galatServer.value = r.galat || 'Gagal menyimpan. Coba lagi.'
    return
  }
  const jenis = l.jenis
  lembar.value = null
  pin.value = ''
  ulang.value = ''
  await muat()
  emit('pesan', jenis === 'tambah' ? 'Kasir ditambahkan. Sampaikan PIN-nya langsung ke orangnya.' : jenis === 'nama' ? 'Nama diubah.' : 'PIN diatur ulang. Sesi lama kasir itu dihentikan.')
}

async function ubahStatus(kasir, aktif) {
  sibuk.value = true
  const r = await auth.kirim('simpanKasir', { id: kasir.id, nama: kasir.nama, aktif })
  sibuk.value = false
  tanya.value = null
  if (!r.ok) {
    emit('pesan', r.galat || 'Gagal mengubah status.')
    return
  }
  await muat()
  emit('pesan', aktif ? `${kasir.nama} diaktifkan kembali.` : `${kasir.nama} dinonaktifkan dan langsung dikeluarkan.`)
}
</script>

<template>
  <section class="rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-kasir">
    <div class="flex items-center justify-between gap-2">
      <h2 id="judul-kasir" class="font-judul text-xl font-bold">Kasir</h2>
      <Tombol class="flex items-center gap-2 !min-h-12 !px-4" @click="bukaLembar('tambah')">
        <PhUserPlus :size="20" aria-hidden="true" />Tambah
      </Tombol>
    </div>
    <p class="mt-1 text-sm text-muted">
      Tiap kasir masuk dengan nama dan PIN sendiri. Pakai nama panggilan: daftar nama terlihat di layar Masuk sebelum login.
    </p>

    <div v-if="memuat && !daftar.length" class="mt-3 h-20 rounded-tombol bg-line/60 motion-safe:animate-pulse" aria-busy="true"></div>
    <div v-else-if="galatMuat" class="mt-3 rounded-tombol border border-bad p-3 text-bad" role="alert">
      <p class="font-medium">{{ galatMuat }}</p>
      <Tombol class="mt-2" varian="kedua" @click="muat">Coba lagi</Tombol>
    </div>
    <p v-else-if="!daftar.length" class="mt-3 rounded-tombol bg-paper p-4 text-center text-muted">Belum ada kasir. Tambahkan kasir pertamamu.</p>
    <ul v-else class="mt-3 flex flex-col gap-2">
      <li v-for="k in daftar" :key="k.id" class="rounded-tombol bg-paper p-3">
        <div class="flex items-center justify-between gap-2">
          <p class="min-w-0 truncate font-medium" :class="k.aktif ? '' : 'text-muted line-through'">{{ k.nama }}</p>
          <span v-if="!k.aktif" class="shrink-0 rounded-full bg-white px-2 py-0.5 text-xs font-medium text-muted">Nonaktif</span>
        </div>
        <div class="mt-2 flex flex-wrap gap-2">
          <button type="button" class="flex min-h-11 items-center gap-1 rounded-tombol bg-white px-3 text-sm font-medium shadow-kartu" @click="bukaLembar('nama', k)">
            <PhPencilSimple :size="18" aria-hidden="true" />Ubah nama
          </button>
          <button type="button" class="flex min-h-11 items-center gap-1 rounded-tombol bg-white px-3 text-sm font-medium shadow-kartu" @click="bukaLembar('pin', k)">
            <PhKey :size="18" aria-hidden="true" />Atur ulang PIN
          </button>
          <button
            v-if="k.aktif"
            type="button"
            class="flex min-h-11 items-center gap-1 rounded-tombol bg-white px-3 text-sm font-medium text-bad shadow-kartu"
            @click="tanya = { kasir: k }"
          >
            <PhUserMinus :size="18" aria-hidden="true" />Nonaktifkan
          </button>
          <button
            v-else
            type="button"
            class="flex min-h-11 items-center gap-1 rounded-tombol bg-white px-3 text-sm font-medium shadow-kartu"
            :disabled="sibuk"
            @click="ubahStatus(k, true)"
          >
            <PhUserCheck :size="18" aria-hidden="true" />Aktifkan
          </button>
        </div>
      </li>
    </ul>

    <LembarBawah :buka="!!lembar" :judul="judulLembar" :kunci="sibuk" @tutup="tutupLembar">
      <form v-if="lembar" class="flex flex-col gap-4" autocomplete="off" novalidate @submit.prevent="simpan">
        <KolomForm v-if="lembar.jenis !== 'pin'" v-model="nama" label="Nama panggilan" :maxlength="BATAS_NAMA_KASIR" :galat="galat.nama" />
        <template v-if="lembar.jenis !== 'nama'">
          <KolomForm
            v-model="pin"
            :label="lembar.jenis === 'tambah' ? 'PIN awal (6 angka)' : 'PIN baru (6 angka)'"
            angka
            rahasia
            :maxlength="6"
            :bantuan="modeDemo ? '' : 'Jangan pakai angka sama atau berurutan.'"
            :galat="galat.pin"
          />
          <KolomForm v-model="ulang" label="Ulangi PIN" angka rahasia :maxlength="6" :galat="galat.ulang" />
          <p class="text-sm text-muted">PIN tidak bisa dilihat lagi setelah disimpan. Sampaikan langsung ke orangnya.</p>
        </template>
        <div v-if="galatServer" class="rounded-tombol border border-bad p-3 text-bad" role="alert">
          <p class="flex items-start gap-2 font-medium"><PhWarning :size="22" class="mt-0.5 shrink-0" aria-hidden="true" />{{ galatServer }}</p>
        </div>
        <Tombol type="submit" :disabled="sibuk">{{ sibuk ? 'Menyimpan…' : 'Simpan' }}</Tombol>
      </form>
    </LembarBawah>

    <Konfirmasi
      :buka="!!tanya"
      judul="Nonaktifkan kasir?"
      :pesan="tanya ? `${tanya.kasir.nama} langsung dikeluarkan dan tidak bisa masuk lagi. Riwayat transaksinya tetap atas namanya, dan akunnya bisa diaktifkan kembali.` : ''"
      label-ya="Nonaktifkan"
      bahaya
      :sibuk="sibuk"
      @ya="ubahStatus(tanya.kasir, false)"
      @batal="tanya = null"
    />
  </section>
</template>
