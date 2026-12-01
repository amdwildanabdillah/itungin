<script setup>
import PanelMerek from './PanelMerek.vue'
// Masuk dan Setup: satu kolom di layar kecil; dua kolom (panel merek di kiri) di layar 1024 px ke atas.
</script>

<template>
  <div class="lg:grid lg:h-dvh lg:grid-cols-2">
    <PanelMerek />
    <div class="lg:h-dvh lg:overflow-y-auto"><slot /></div>
  </div>
</template>
