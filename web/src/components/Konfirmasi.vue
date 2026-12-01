<script setup>
import LembarBawah from './LembarBawah.vue'
import Tombol from './Tombol.vue'

defineProps({
  buka: Boolean,
  judul: { type: String, required: true },
  pesan: String,
  labelYa: { type: String, default: 'Lanjutkan' },
  bahaya: Boolean,
  sibuk: Boolean,
})
const emit = defineEmits(['ya', 'batal'])
</script>

<template>
  <LembarBawah :buka="buka" :judul="judul" :kunci="sibuk" @tutup="emit('batal')">
    <div class="flex flex-col gap-4">
      <p v-if="pesan">{{ pesan }}</p>
      <slot />
      <div class="flex flex-col gap-2">
        <Tombol :varian="bahaya ? 'bahaya' : 'utama'" :disabled="sibuk" @click="emit('ya')">
          {{ sibuk ? 'Memproses…' : labelYa }}
        </Tombol>
        <Tombol varian="kedua" :disabled="sibuk" @click="emit('batal')">Kembali</Tombol>
      </div>
    </div>
  </LembarBawah>
</template>
