<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { PhX } from '@phosphor-icons/vue'

const props = defineProps({
  buka: Boolean,
  judul: { type: String, required: true },
  penuh: Boolean, // HP: layar penuh. Desktop tetap dialog di tengah.
  kunci: Boolean, // tidak bisa ditutup (misalnya saat menyimpan)
})
const emit = defineEmits(['tutup'])
const kotak = ref(null)

function tutup() {
  if (!props.kunci) emit('tutup')
}
function tombol(e) {
  if (e.key === 'Escape') tutup()
}

watch(
  () => props.buka,
  async (b) => {
    document.body.style.overflow = b ? 'hidden' : ''
    if (b) {
      window.addEventListener('keydown', tombol)
      await nextTick()
      kotak.value?.focus()
    } else {
      window.removeEventListener('keydown', tombol)
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  document.body.style.overflow = ''
  window.removeEventListener('keydown', tombol)
})
</script>

<template>
  <Teleport to="body">
    <div v-if="buka" class="fixed inset-0 z-40 flex items-end justify-center md:items-center">
      <div class="absolute inset-0 bg-ink/50" aria-hidden="true" @click="tutup"></div>
      <div
        ref="kotak"
        role="dialog"
        aria-modal="true"
        :aria-label="judul"
        tabindex="-1"
        class="relative flex w-full flex-col bg-paper shadow-kartu outline-none md:max-w-[480px] md:rounded-kartu"
        :class="penuh ? 'h-dvh md:h-auto md:max-h-[92dvh]' : 'max-h-[92dvh] rounded-t-[20px]'"
      >
        <header class="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
          <h2 class="truncate font-judul text-xl font-bold">{{ judul }}</h2>
          <button
            type="button"
            class="flex h-12 w-12 shrink-0 items-center justify-center rounded-tombol bg-white disabled:opacity-40"
            aria-label="Tutup"
            :disabled="kunci"
            @click="tutup"
          >
            <PhX :size="22" aria-hidden="true" />
          </button>
        </header>
        <div class="min-h-0 flex-1 overflow-y-auto px-4 pb-4"><slot /></div>
        <footer
          v-if="$slots.kaki"
          class="border-t border-line bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] md:rounded-b-kartu"
        >
          <slot name="kaki" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>
