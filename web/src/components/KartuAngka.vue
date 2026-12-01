<script setup>
import { PhArrowDown, PhArrowUp, PhEquals, PhInfo } from '@phosphor-icons/vue'

defineProps({
  label: { type: String, required: true },
  nilai: { type: String, required: true },
  delta: Object, // { arah: naik | turun | sama | baru | kosong, teks }
  catatan: String,
  aksen: Boolean, // latar lime: hanya untuk angka terpenting
  besar: Boolean,
})
</script>

<template>
  <div class="min-w-0 rounded-kartu p-4 shadow-kartu" :class="aksen ? 'bg-lime' : 'bg-white'">
    <p class="text-sm font-medium">{{ label }}</p>
    <!-- Ukuran angka mengecil di layar sempit supaya muat di kartu setengah lebar; [overflow-wrap:anywhere] adalah pengaman terakhir. -->
    <p class="angka mt-1 font-judul leading-none font-bold [overflow-wrap:anywhere]" :class="besar ? 'text-[clamp(1rem,4.4vw,2.5rem)]' : 'text-[clamp(1rem,4.4vw,1.875rem)]'">{{ nilai }}</p>
    <p v-if="delta" class="mt-2 flex items-center gap-1 text-sm" :class="delta.arah === 'turun' ? 'font-medium' : ''">
      <PhArrowUp v-if="delta.arah === 'naik'" :size="16" weight="bold" aria-hidden="true" />
      <PhArrowDown v-else-if="delta.arah === 'turun'" :size="16" weight="bold" aria-hidden="true" />
      <PhEquals v-else :size="16" aria-hidden="true" />
      {{ delta.teks }}
    </p>
    <p v-if="catatan" class="mt-1 flex items-start gap-1 text-sm">
      <PhInfo :size="16" class="mt-0.5 shrink-0" aria-hidden="true" />{{ catatan }}
    </p>
  </div>
</template>
