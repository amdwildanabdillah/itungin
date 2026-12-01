<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { PhFlashlight } from '@phosphor-icons/vue'
import { mulaiPindai } from '../lib/pindai'
import LembarBawah from './LembarBawah.vue'
import Tombol from './Tombol.vue'

// Lembar kamera yang terus menyala: tiap kode terbaca dikirim lewat `kode`. Kamera hanya hidup selama lembar terbuka.
// `jeda`: pembacaan ditahan (kamera tetap menyala), dipakai saat panel lain sedang terbuka di atasnya.
// Selalu ada jalan keluar: ketik kode manual (izin ditolak, tanpa kamera, atau mesin belum termuat).
const props = defineProps({ buka: Boolean, jeda: Boolean })
const emit = defineEmits(['tutup', 'kode'])

const video = ref(null)
const status = ref('memuat') // memuat | siap | galat | latar
const pesan = ref('')
const adaLampu = ref(false)
const lampuHidup = ref(false)
const manual = ref('')
let sesi = null

function henti() {
  sesi?.berhenti()
  sesi = null
  adaLampu.value = false
  lampuHidup.value = false
}

async function mulai() {
  henti()
  status.value = 'memuat'
  pesan.value = ''
  await nextTick()
  if (!props.buka || !video.value) return
  const s = mulaiPindai({
    video: video.value,
    saatKode: (k) => emit('kode', k),
    saatBerhenti: (sebab) => {
      if (sebab === 'latar') {
        status.value = 'latar'
        adaLampu.value = false
      }
    },
    jeda: () => props.jeda,
  })
  sesi = s
  try {
    await s.siap
    if (sesi !== s) return
    adaLampu.value = s.lampu.ada
    status.value = 'siap'
  } catch (e) {
    if (sesi !== s) return
    status.value = 'galat'
    pesan.value = e?.message || 'Kamera tidak bisa dipakai. Ketik kodenya.'
  }
}

watch(
  () => props.buka,
  (b) => {
    if (b) mulai()
    else {
      henti()
      manual.value = ''
    }
  },
  { immediate: true },
)
onBeforeUnmount(henti)

async function ubahLampu() {
  if (!sesi) return
  const ok = await sesi.lampu.atur(!lampuHidup.value)
  if (ok) lampuHidup.value = !lampuHidup.value
}
function pakaiManual() {
  const k = manual.value.trim()
  if (!k) return
  manual.value = ''
  emit('kode', k)
}
</script>

<template>
  <LembarBawah :buka="buka" judul="Pindai kode" @tutup="emit('tutup')">
    <div class="flex flex-col gap-3" data-testid="lembar-pindai">
      <div class="relative aspect-[4/3] w-full overflow-hidden rounded-kartu bg-ink">
        <video ref="video" class="h-full w-full object-cover" playsinline muted aria-label="Tampilan kamera"></video>
        <div v-if="status === 'siap'" class="pointer-events-none absolute inset-x-[12%] top-1/2 h-0.5 -translate-y-1/2 bg-white/80" aria-hidden="true"></div>
        <p v-if="status === 'memuat'" class="absolute inset-0 flex items-center justify-center p-4 text-center text-sm font-medium text-white" role="status">Menyalakan kamera…</p>
        <div v-else-if="status === 'galat' || status === 'latar'" class="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center text-white" role="alert">
          <p class="text-sm font-medium">{{ status === 'latar' ? 'Kamera dimatikan karena aplikasi pindah ke latar.' : pesan }}</p>
          <Tombol v-if="status === 'latar' || pesan.includes('internet')" varian="kedua" @click="mulai">Coba lagi</Tombol>
        </div>
      </div>
      <p v-if="status === 'siap'" class="text-center text-sm text-muted" role="status">Arahkan kamera ke kode batang. Kode terbaca otomatis.</p>
      <button
        v-if="adaLampu"
        type="button"
        class="flex min-h-12 items-center justify-center gap-2 rounded-tombol bg-white font-medium shadow-kartu"
        :aria-pressed="lampuHidup"
        @click="ubahLampu"
      >
        <PhFlashlight :size="22" :weight="lampuHidup ? 'fill' : 'regular'" aria-hidden="true" />{{ lampuHidup ? 'Matikan lampu' : 'Nyalakan lampu' }}
      </button>
      <form class="flex gap-2" novalidate @submit.prevent="pakaiManual">
        <label class="min-w-0 flex-1">
          <span class="sr-only">Ketik kode</span>
          <input
            v-model="manual"
            type="text"
            inputmode="text"
            autocomplete="off"
            autocapitalize="off"
            placeholder="Atau ketik kodenya"
            maxlength="40"
            class="h-12 w-full rounded-tombol border border-line bg-white px-3 text-base"
            data-testid="pindai-manual"
          />
        </label>
        <Tombol type="submit" class="shrink-0" :disabled="!manual.trim()">Pakai</Tombol>
      </form>
      <Tombol varian="kedua" @click="emit('tutup')">Selesai</Tombol>
    </div>
  </LembarBawah>
</template>
