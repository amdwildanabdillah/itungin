<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { DURASI_GERAK_KURANG_MS, DURASI_MS, kurangiGerak, perluPembuka, tandaiDitampilkan } from '../lib/pembuka'

// Menutupi layar paling lama 1 detik, TANPA menangkap sentuhan (pointer-events-none): halaman di bawahnya sudah siap dipakai.
const tampil = ref(false)
const tanpaGerak = ref(false)
let pewaktu

onMounted(() => {
  if (!perluPembuka()) return
  tandaiDitampilkan() // sekali per sesi buka
  tanpaGerak.value = kurangiGerak()
  tampil.value = true
  pewaktu = setTimeout(() => (tampil.value = false), tanpaGerak.value ? DURASI_GERAK_KURANG_MS : DURASI_MS)
})
onBeforeUnmount(() => clearTimeout(pewaktu))
</script>

<template>
  <div
    v-if="tampil"
    class="pembuka pointer-events-none fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-blue text-white"
    :class="{ 'pembuka-gerak': !tanpaGerak }"
    aria-hidden="true"
    data-testid="layar-pembuka"
  >
    <img src="/icons/logo.svg" alt="" width="96" height="96" class="h-24 w-24 rounded-[22px]" />
    <p class="font-judul text-3xl font-bold">Itungin</p>
  </div>
</template>
