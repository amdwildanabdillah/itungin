<script setup>
import { computed, ref } from 'vue'
import { PhDownloadSimple } from '@phosphor-icons/vue'
import { perluKartuPasang, tundaPasang } from '../lib/pasang'
import { usePwaStore } from '../stores/pwa'
import Tombol from './Tombol.vue'

// Kartu kecil "Pasang Itungin di perangkat ini". Hanya dipasang di Masuk dan Pengaturan (bukan di layar kasir).
const pwa = usePwaStore()
const ditunda = ref(false)
const tampil = computed(() => !ditunda.value && perluKartuPasang(pwa))

function nanti() {
  tundaPasang()
  ditunda.value = true
}
async function pasang() {
  await pwa.pasang()
}
</script>

<template>
  <section v-if="tampil" class="rounded-kartu bg-white p-3 text-left shadow-kartu" aria-label="Saran pasang aplikasi" data-testid="kartu-pasang">
    <p class="flex items-center gap-2 text-sm font-bold"><PhDownloadSimple :size="20" aria-hidden="true" />Pasang Itungin di perangkat ini</p>
    <p v-if="pwa.petunjukIos && !pwa.bisaPasang" class="mt-1 text-sm text-muted">Ketuk Bagikan, lalu Tambah ke Layar Utama.</p>
    <div class="mt-2 flex gap-2">
      <Tombol v-if="pwa.bisaPasang" class="!min-h-11 flex-1 !px-3 !text-sm" @click="pasang">Pasang</Tombol>
      <Tombol varian="kedua" class="!min-h-11 flex-1 !px-3 !text-sm" @click="nanti">Nanti</Tombol>
    </div>
  </section>
</template>
