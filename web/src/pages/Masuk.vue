<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { PhArrowLeft, PhUserCircle } from '@phosphor-icons/vue'
import { penggunaTerakhir, useAuthStore } from '../stores/auth'
import { PANJANG_PIN, tambahDigit, hapusDigit, sisaDetik } from '../lib/pin'
import KakiVersi from '../components/KakiVersi.vue'
import KartuPasang from '../components/KartuPasang.vue'
import TataLetakMasuk from '../components/TataLetakMasuk.vue'
import PapanAngka from '../components/PapanAngka.vue'
import Tombol from '../components/Tombol.vue'

const router = useRouter()
const auth = useAuthStore()

const nama = import.meta.env.VITE_NAMA_APLIKASI || 'Itungin'
const modeDemo = import.meta.env.VITE_MODE_DEMO === 'true'

// Mode demo: dua tombol "Coba sebagai Toko/Warkop", peran Pemilik (bawaan) atau Kasir. Tanpa PIN dan tanpa daftar nama.
const peranDemo = ref('pemilik')
const jenisDemoSibuk = ref('')
const galatDemo = ref('')
async function cobaDemo(jenis) {
  if (jenisDemoSibuk.value) return
  jenisDemoSibuk.value = jenis
  galatDemo.value = ''
  const r = await auth.masukDemo(jenis, peranDemo.value)
  jenisDemoSibuk.value = ''
  if (r.ok) router.replace('/')
  else galatDemo.value = r.galat || 'Demo belum bisa dibuka. Coba lagi.'
}

// Langkah 1: pilih nama. Langkah 2: PIN akun itu.
const pengguna = ref([])
const memuatDaftar = ref(true)
const galatDaftar = ref('')
const terpilih = ref(null)

const pin = ref('')
const sibuk = ref(false)
const pesan = ref('')
const getar = ref(false)
const tahanSampai = ref({}) // per id akun: kunci salah-PIN berlaku per akun, bukan untuk semua orang
const sekarang = ref(Date.now())

const sisa = computed(() => (terpilih.value ? sisaDetik(tahanSampai.value[terpilih.value.id] || 0, sekarang.value) : 0))
const ditahan = computed(() => sisa.value > 0)
const nonaktif = computed(() => sibuk.value || ditahan.value)

let pewaktu
onMounted(() => {
  pewaktu = setInterval(() => (sekarang.value = Date.now()), 250)
  if (modeDemo) memuatDaftar.value = false
  else muatDaftar()
})
onUnmounted(() => {
  clearInterval(pewaktu)
})

async function muatDaftar() {
  memuatDaftar.value = true
  galatDaftar.value = ''
  const r = await auth.daftarPengguna()
  memuatDaftar.value = false
  if (!r.ok) {
    galatDaftar.value = r.galat || 'Daftar nama belum bisa dimuat.'
    return
  }
  // Usaha yang baru dipasang belum punya PIN: arahkan ke layar setup.
  if (r.data.perluSetup) {
    router.replace('/setup')
    return
  }
  pengguna.value = r.data.pengguna
  // Nama yang terakhir dipakai di perangkat ini langsung terpilih.
  const terakhir = pengguna.value.find((p) => p.id === penggunaTerakhir())
  if (terakhir) pilih(terakhir)
}

function pilih(p) {
  terpilih.value = p
  pin.value = ''
  pesan.value = ''
}

function gantiNama() {
  terpilih.value = null
  pin.value = ''
  pesan.value = ''
}

function digit(d) {
  if (nonaktif.value) return
  pesan.value = ''
  pin.value = tambahDigit(pin.value, d)
  if (pin.value.length === PANJANG_PIN) kirim()
}

function hapus() {
  if (nonaktif.value) return
  pin.value = hapusDigit(pin.value)
}

async function kirim() {
  const akun = terpilih.value
  sibuk.value = true
  const r = await auth.masukDenganPin(akun.id, pin.value)
  sibuk.value = false
  pin.value = ''
  if (r.ok) {
    // Layar modal awal hanya bila memang tidak ada shift terbuka. Shift lama tidak pernah ditutup otomatis.
    router.replace(r.data.shiftTerbuka ? '/' : '/shift')
    return
  }
  if (r.data?.tahanDetik) {
    sekarang.value = Date.now()
    tahanSampai.value = { ...tahanSampai.value, [akun.id]: sekarang.value + r.data.tahanDetik * 1000 }
    pesan.value = ''
  } else {
    pesan.value = r.galat || 'PIN salah'
    if (!r.jaringan) {
      getar.value = true
      setTimeout(() => (getar.value = false), 450)
    }
  }
}
</script>

<template>
  <TataLetakMasuk>
  <!-- Tinggi tepat satu layar (100dvh); di layar pendek jarak, logo, dan tombol angka dikecilkan supaya semuanya muat tanpa gulir. -->
  <main class="mx-auto flex h-dvh w-full max-w-[420px] flex-col justify-center gap-6 overflow-y-auto p-4 md:p-6 [@media(max-height:800px)]:gap-3 [@media(max-height:800px)]:py-2">
    <header class="text-center">
      <img src="/icons/logo.svg" alt="" width="72" height="72" class="mx-auto mb-3 h-[72px] w-[72px] rounded-[16px] lg:hidden [@media(max-height:800px)]:mb-1 [@media(max-height:800px)]:h-10 [@media(max-height:800px)]:w-10 [@media(max-height:800px)]:rounded-[10px]" />
      <h1 class="truncate font-judul text-3xl font-bold lg:hidden [@media(max-height:800px)]:text-2xl">{{ nama }}</h1>
      <!-- Slogan: seimbang antar baris, dan "Google Sheet-mu." tidak terputus di tanda hubung. -->
      <p class="slogan mt-1 text-sm text-balance text-muted lg:hidden">Kasir dan stok untuk usaha kecil, langsung di <span class="whitespace-nowrap">Google Sheet-mu.</span></p>
      <p class="mt-1 text-muted">{{ modeDemo ? 'Coba aplikasinya, tanpa PIN' : terpilih ? `Masuk sebagai ${terpilih.nama}` : 'Pilih nama kamu' }}</p>
    </header>

    <!-- Langkah 1: pilih nama -->
    <section v-if="!modeDemo && !terpilih" aria-label="Daftar nama">
      <div v-if="memuatDaftar" class="flex flex-col gap-2" aria-busy="true">
        <div v-for="i in 3" :key="i" class="h-14 rounded-kartu bg-line/60 motion-safe:animate-pulse"></div>
      </div>
      <div v-else-if="galatDaftar" class="rounded-kartu bg-white p-6 text-center shadow-kartu" role="alert">
        <p class="font-medium text-bad">{{ galatDaftar }}</p>
        <Tombol class="mt-3" @click="muatDaftar">Coba lagi</Tombol>
      </div>
      <ul v-else class="flex max-h-[60dvh] flex-col gap-2 overflow-y-auto">
        <li v-for="p in pengguna" :key="p.id">
          <button
            type="button"
            class="flex min-h-14 w-full items-center gap-3 rounded-kartu bg-white px-4 text-left text-lg font-medium shadow-kartu active:bg-paper"
            @click="pilih(p)"
          >
            <PhUserCircle :size="28" aria-hidden="true" />
            <span class="min-w-0 truncate">{{ p.nama }}</span>
            <span v-if="p.peran === 'pemilik'" class="ml-auto shrink-0 rounded-full bg-paper px-2 py-0.5 text-xs font-medium text-muted">pemilik</span>
          </button>
        </li>
      </ul>
    </section>

    <!-- Langkah 2: PIN -->
    <template v-else-if="!modeDemo">
      <div
        class="flex justify-center gap-4"
        :class="{ getar }"
        role="img"
        :aria-label="`${pin.length} dari ${PANJANG_PIN} angka terisi`"
      >
        <span
          v-for="i in PANJANG_PIN"
          :key="i"
          class="h-4 w-4 rounded-full border-2 border-ink"
          :class="i <= pin.length ? 'bg-ink' : 'bg-transparent'"
        ></span>
      </div>

      <p class="min-h-6 text-center font-medium" role="alert" aria-live="assertive">
        <template v-if="ditahan">
          <span class="text-warn">Terlalu banyak percobaan. Coba lagi dalam {{ sisa }} detik.</span>
        </template>
        <span v-else-if="pesan" class="text-bad">{{ pesan }}</span>
        <span v-else-if="sibuk" class="text-muted">Memeriksa…</span>
      </p>

      <!-- Keyboard fisik ditangani oleh PapanAngka (satu penangkap saja): jangan pasang penangkap sendiri di sini. -->
      <PapanAngka :nonaktif="nonaktif" padat @digit="digit" @hapus="hapus" />

      <button
        type="button"
        class="mx-auto flex min-h-12 items-center gap-2 rounded-tombol px-4 font-medium text-blue disabled:opacity-50"
        :disabled="sibuk"
        @click="gantiNama"
      >
        <PhArrowLeft :size="20" aria-hidden="true" />Ganti nama
      </button>
    </template>

    <section v-if="modeDemo" class="rounded-kartu bg-white p-4 shadow-kartu" aria-label="Coba demo">
      <p class="text-sm text-muted">Data contoh, direset tiap malam.</p>
      <div class="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Masuk sebagai">
        <button
          v-for="p in [['pemilik', 'Pemilik'], ['kasir', 'Kasir']]"
          :key="p[0]"
          type="button"
          class="min-h-12 rounded-tombol px-4 font-bold"
          :class="peranDemo === p[0] ? 'bg-ink text-white' : 'bg-paper text-ink'"
          :aria-pressed="peranDemo === p[0]"
          :disabled="!!jenisDemoSibuk"
          @click="peranDemo = p[0]"
        >
          {{ p[1] }}
        </button>
      </div>
      <div class="mt-3 flex flex-col gap-2">
        <Tombol :disabled="!!jenisDemoSibuk" @click="cobaDemo('toko')">{{ jenisDemoSibuk === 'toko' ? 'Membuka…' : 'Coba sebagai Toko' }}</Tombol>
        <Tombol :disabled="!!jenisDemoSibuk" @click="cobaDemo('warkop')">{{ jenisDemoSibuk === 'warkop' ? 'Membuka…' : 'Coba sebagai Warkop' }}</Tombol>
      </div>
      <p v-if="galatDemo" class="mt-3 text-sm text-bad" role="alert">{{ galatDemo }}</p>
      <p class="mt-3 text-center text-xs text-muted">Dibuat oleh Vixel Creative</p>
    </section>
    <KartuPasang v-if="!terpilih || modeDemo" />
    <KakiVersi class="lg:hidden" />
  </main>
  </TataLetakMasuk>
</template>
