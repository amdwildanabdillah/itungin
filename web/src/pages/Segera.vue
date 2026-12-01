<script setup>
import { useRoute } from 'vue-router'
import Kerangka from '../components/Kerangka.vue'

const route = useRoute()
</script>

<template>
  <Kerangka>
    <section class="mx-auto max-w-[720px] rounded-kartu bg-white p-6 shadow-kartu">
      <h1 class="font-judul text-xl font-bold">{{ route.meta.judul }}</h1>
      <p class="mt-1 text-muted">Segera hadir. Halaman ini dibuat di milestone berikutnya.</p>
    </section>
  </Kerangka>
</template>
