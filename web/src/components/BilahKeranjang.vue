<script setup>
import { PhShoppingCart } from '@phosphor-icons/vue'
import { formatRupiah } from '../lib/uang'
import Tombol from './Tombol.vue'

defineProps({ jumlah: Number, total: Number })
const emit = defineEmits(['buka', 'bayar'])
</script>

<template>
  <div
    class="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 flex items-center gap-3 border-t border-line bg-white px-4 py-2 shadow-kartu lg:hidden"
  >
    <button type="button" class="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left" aria-label="Lihat keranjang" @click="emit('buka')">
      <span class="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-paper">
        <PhShoppingCart :size="22" aria-hidden="true" />
        <span class="angka absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-blue px-1 text-xs font-bold text-white">{{ jumlah }}</span>
      </span>
      <span class="min-w-0">
        <span class="block text-xs text-muted">Total</span>
        <span class="angka block truncate text-lg font-bold">{{ formatRupiah(total) }}</span>
      </span>
    </button>
    <Tombol class="shrink-0" @click="emit('bayar')">Bayar</Tombol>
  </div>
</template>
