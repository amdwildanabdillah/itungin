<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { PhCheckCircle, PhWarning } from '@phosphor-icons/vue'
import { JENIS_USAHA, BATAS_SETUP, isiSetup, rapikanKode, validasiSetup } from '../lib/setup'
import { sisaDetik } from '../lib/pin'
import { useAuthStore } from '../stores/auth'
import KolomForm from '../components/KolomForm.vue'
import TataLetakMasuk from '../components/TataLetakMasuk.vue'
import Tombol from '../components/Tombol.vue'

const router = useRouter()
const auth = useAuthStore()
const nama = import.meta.env.VITE_NAMA_APLIKASI || 'Itungin'

const f = ref({ kode: '', nama_usaha: '', jenis: '', email: '', pin_pemilik: '', ulang_pemilik: '', pin_kasir: '', ulang_kasir: '' })
const galat = ref({})
const galatUmum = ref('')
const sibuk = ref(false)
const memeriksa = ref(true)
const tahanSampai = ref(0)
const sekarang = ref(Date.now())
let pewaktu

const sisa = computed(() => sisaDetik(tahanSampai.value, sekarang.value))

onMounted(async () => {
  pewaktu = setInterval(() => (sekarang.value = Date.now()), 500)
  // Setup hanya untuk usaha yang belum dipasang. Bila sudah, kembali ke layar Masuk.
  const r = await auth.daftarPengguna()
  memeriksa.value = false
  if (r.ok && !r.data.perluSetup) router.replace('/masuk')
})

function ubahKode(v) {
  f.value.kode = rapikanKode(v)
}

async function selesai() {
  if (sibuk.value || sisa.value > 0) return
  galat.value = validasiSetup(f.value)
  galatUmum.value = ''
  if (Object.keys(galat.value).length) return
  sibuk.value = true
  const r = await auth.setupAwal(isiSetup(f.value))
  sibuk.value = false
  if (r.ok) {
    f.value = { kode: '', nama_usaha: '', jenis: '', email: '', pin_pemilik: '', ulang_pemilik: '', pin_kasir: '', ulang_kasir: '' }
    router.replace('/')
    return
  }
  if (r.data?.tahanDetik) tahanSampai.value = Date.now() + r.data.tahanDetik * 1000
  const kolom = r.data?.kolom
  if (kolom && kolom in f.value) galat.value = { [kolom]: r.galat }
  else if (r.galat === 'Kode setup salah') galat.value = { kode: r.galat }
  else galatUmum.value = r.galat || 'Pemasangan gagal. Coba lagi.'
}
</script>

<template>
  <TataLetakMasuk>
  <main class="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col justify-center gap-5 p-4 md:p-6">
    <header class="text-center">
      <h1 class="truncate font-judul text-3xl font-bold">{{ nama }}</h1>
      <p class="mt-1 text-muted">Pemasangan pertama</p>
    </header>

    <div v-if="memeriksa" class="h-40 rounded-kartu bg-line/60 motion-safe:animate-pulse" aria-busy="true"></div>

    <form v-else class="flex flex-col gap-4" novalidate @submit.prevent="selesai">
      <KolomForm
        :model-value="f.kode"
        label="Kode setup"
        :maxlength="BATAS_SETUP.kode + 4"
        bantuan="Kode 8 karakter yang tampil di Log editor skrip setelah menjalankan setup."
        :galat="galat.kode"
        @update:model-value="ubahKode"
      />
      <KolomForm v-model="f.nama_usaha" label="Nama usaha" :maxlength="BATAS_SETUP.nama" :galat="galat.nama_usaha" />

      <fieldset>
        <legend class="text-sm font-medium">Jenis usaha</legend>
        <div class="mt-1 grid grid-cols-1 gap-2" role="group" aria-label="Jenis usaha">
          <button
            v-for="j in JENIS_USAHA"
            :key="j.id"
            type="button"
            class="rounded-tombol px-4 py-3 text-left"
            :class="f.jenis === j.id ? 'bg-ink text-white' : 'bg-white text-ink shadow-kartu'"
            :aria-pressed="f.jenis === j.id"
            @click="f.jenis = j.id"
          >
            <span class="flex items-center gap-2 font-bold"><PhCheckCircle v-if="f.jenis === j.id" :size="20" weight="fill" aria-hidden="true" />{{ j.nama }}</span>
            <span class="block text-sm" :class="f.jenis === j.id ? 'text-white/80' : 'text-muted'">{{ j.ket }}</span>
          </button>
        </div>
        <p v-if="galat.jenis" class="mt-1 text-sm text-bad" role="alert">{{ galat.jenis }}</p>
      </fieldset>

      <KolomForm v-model="f.email" label="Email pemilik (untuk laporan dan peringatan)" tipe-input="email" :galat="galat.email" />
      <KolomForm v-model="f.pin_pemilik" label="PIN pemilik (6 angka)" angka rahasia :maxlength="6" :galat="galat.pin_pemilik" />
      <KolomForm v-model="f.ulang_pemilik" label="Ulangi PIN pemilik" angka rahasia :maxlength="6" :galat="galat.ulang_pemilik" />
      <KolomForm v-model="f.pin_kasir" label="PIN kasir pertama (6 angka)" angka rahasia :maxlength="6" bantuan="Akun Kasir 1. Kasir lain bisa ditambah nanti di Pengaturan." :galat="galat.pin_kasir" />
      <KolomForm v-model="f.ulang_kasir" label="Ulangi PIN kasir" angka rahasia :maxlength="6" :galat="galat.ulang_kasir" />

      <div v-if="galatUmum" class="rounded-tombol border border-bad bg-white p-3 text-bad" role="alert">
        <p class="flex items-start gap-2 font-medium"><PhWarning :size="22" class="mt-0.5 shrink-0" aria-hidden="true" />{{ galatUmum }}</p>
      </div>
      <p v-if="sisa > 0" class="text-sm text-warn" role="status">Terlalu banyak kode salah. Coba lagi dalam {{ sisa }} detik.</p>

      <Tombol type="submit" :disabled="sibuk || sisa > 0">{{ sibuk ? 'Memasang…' : 'Selesai pasang' }}</Tombol>
      <p class="text-center text-xs text-muted">PIN tidak bisa dilihat lagi setelah disimpan. Catat di tempat aman.</p>
    </form>
  </main>
  </TataLetakMasuk>
</template>
