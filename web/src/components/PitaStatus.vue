<script setup>
import { computed, ref } from 'vue'
import { PhCloudSlash, PhPaperPlaneTilt, PhWarning } from '@phosphor-icons/vue'
import { useAntreanStore } from '../stores/antrean'
import { useAuthStore } from '../stores/auth'
import { useKoneksiStore } from '../stores/koneksi'
import { usePwaStore } from '../stores/pwa'
import PanelAntrean from './PanelAntrean.vue'

const antrean = useAntreanStore()
const auth = useAuthStore()
const koneksi = useKoneksiStore()
const pwa = usePwaStore()
const panel = ref(false)
const r = computed(() => antrean.ringkas)

// Satu pita menampilkan keadaan terpenting lebih dulu.
const pita = computed(() => {
  if (pwa.galatMuat) return { jenis: 'bad', teks: 'Halaman gagal dimuat. Muat ulang aplikasi.', aksi: 'Muat ulang', tekan: () => location.reload() }
  if (r.value.ditolak) return { jenis: 'bad', teks: `${r.value.ditolak} penjualan ditolak server`, aksi: 'Lihat', tekan: () => (panel.value = true) }
  if (antrean.butuhMasuk && r.value.tertunda) return { jenis: 'warn', teks: `${r.value.tertunda} penjualan menunggu. Masuk lagi untuk mengirim.` }
  if (!koneksi.tersambung) {
    return {
      jenis: 'warn',
      teks: r.value.tertunda ? `Offline. ${r.value.tertunda} penjualan menunggu dikirim.` : 'Offline. Penjualan tetap dicatat di HP ini dan dikirim nanti.',
      aksi: r.value.tertunda ? 'Lihat' : '',
      tekan: () => (panel.value = true),
    }
  }
  if (r.value.tertunda) return { jenis: 'info', teks: `Mengirim ${r.value.tertunda} penjualan…`, aksi: 'Lihat', tekan: () => (panel.value = true) }
  if (pwa.perluMuatUlang) return { jenis: 'info', teks: 'Versi baru tersedia.', aksi: 'Muat ulang', tekan: () => pwa.terapkan() }
  return null
})
const kelas = { bad: 'border-bad text-bad', warn: 'border-warn text-warn', info: 'border-line text-ink' }
</script>

<template>
  <div v-if="auth.masuk">
    <div
      v-if="pita"
      class="mx-4 mb-3 flex items-center gap-3 rounded-tombol border bg-white px-3 py-2 text-sm font-medium shadow-kartu lg:mx-6"
      :class="kelas[pita.jenis]"
      role="status"
    >
      <PhWarning v-if="pita.jenis === 'bad'" :size="20" class="shrink-0" aria-hidden="true" />
      <PhCloudSlash v-else-if="!koneksi.tersambung" :size="20" class="shrink-0" aria-hidden="true" />
      <PhPaperPlaneTilt v-else :size="20" class="shrink-0" aria-hidden="true" />
      <span class="min-w-0 flex-1">{{ pita.teks }}</span>
      <button v-if="pita.aksi" type="button" class="min-h-10 shrink-0 rounded-tombol px-3 font-bold underline" @click="pita.tekan()">
        {{ pita.aksi }}
      </button>
    </div>
    <PanelAntrean :buka="panel" @tutup="panel = false" />
  </div>
</template>
