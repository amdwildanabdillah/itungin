<script setup>
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { PhBackspace } from '@phosphor-icons/vue'
import { tanganiKeyboardAngka } from '../lib/keyboard'

// Papan angka layar. Di komputer juga bisa diketik: 0-9 mengisi, Backspace menghapus, dan (bila tangkapEnter) Enter
// memicu tombol utama lewat event `enter`. Tombol tidak ditangkap saat fokus ada di kolom isian teks.
const props = defineProps({
  nonaktif: Boolean,
  keyboard: { type: Boolean, default: true }, // matikan sementara, misalnya saat dialog konfirmasi terbuka di atasnya
  tangkapEnter: Boolean,
  padat: Boolean, // layar pendek (tinggi < 800 px): tombol 48 px dan jarak kecil, supaya papan angka muat tanpa gulir
})
const emit = defineEmits(['digit', 'hapus', 'enter'])

function tombolKeyboard(e) {
  if (!props.keyboard || props.nonaktif) return
  tanganiKeyboardAngka(e, {
    digit: (d) => emit('digit', d),
    hapus: () => emit('hapus'),
    enter: props.tangkapEnter ? () => emit('enter') : undefined,
  })
}
onMounted(() => window.addEventListener('keydown', tombolKeyboard))
onBeforeUnmount(() => window.removeEventListener('keydown', tombolKeyboard))

const baris = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']]
const kelasTombol = computed(
  () =>
    'angka rounded-tombol bg-white text-2xl font-bold shadow-kartu active:bg-paper disabled:opacity-40 ' +
    (props.padat ? 'h-16 [@media(max-height:800px)]:h-12' : 'h-16'),
)
</script>


<template>
  <div class="grid grid-cols-3 gap-3" :class="padat ? '[@media(max-height:800px)]:gap-2' : ''">
    <template v-for="b in baris" :key="b[0]">
      <button
        v-for="d in b"
        :key="d"
        type="button"
        :class="kelasTombol"
        :disabled="nonaktif"
        @click="emit('digit', d)"
      >
        {{ d }}
      </button>
    </template>
    <span aria-hidden="true"></span>
    <button type="button" :class="kelasTombol" :disabled="nonaktif" @click="emit('digit', '0')">0</button>
    <button
      type="button"
      :class="kelasTombol + ' flex items-center justify-center'"
      :disabled="nonaktif"
      aria-label="Hapus angka terakhir"
      @click="emit('hapus')"
    >
      <PhBackspace :size="28" aria-hidden="true" />
    </button>
  </div>
</template>
