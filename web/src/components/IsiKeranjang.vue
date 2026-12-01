<script setup>
import { PhMinus, PhPlus, PhTrash } from '@phosphor-icons/vue'
import { useKeranjangStore } from '../stores/keranjang'
import { formatRupiah } from '../lib/uang'

// Perubahan jumlah dilaporkan ke induk, yang menerapkan aturan stok.
const emit = defineEmits(['ubah'])
const keranjang = useKeranjangStore()
const tombol = 'flex h-12 w-12 items-center justify-center rounded-tombol bg-paper'
</script>

<template>
  <ul class="flex flex-col divide-y divide-line">
    <li v-for="b in keranjang.daftar" :key="b.id" class="flex items-center gap-3 py-3">
      <div class="min-w-0 flex-1">
        <p class="line-clamp-2 break-words text-sm font-medium leading-snug">{{ b.nama }}</p>
        <p class="angka text-sm text-muted">{{ formatRupiah(b.harga_jual) }} × {{ b.jumlah }}</p>
        <p class="angka font-bold">{{ formatRupiah(b.harga_jual * b.jumlah) }}</p>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <button type="button" :class="tombol" :aria-label="b.jumlah === 1 ? `Hapus ${b.nama}` : `Kurangi ${b.nama}`" @click="emit('ubah', b.id, b.jumlah - 1)">
          <PhTrash v-if="b.jumlah === 1" :size="20" aria-hidden="true" />
          <PhMinus v-else :size="20" aria-hidden="true" />
        </button>
        <span class="angka w-8 text-center font-bold" aria-live="polite">{{ b.jumlah }}</span>
        <button type="button" :class="tombol" :aria-label="`Tambah ${b.nama}`" @click="emit('ubah', b.id, b.jumlah + 1)">
          <PhPlus :size="20" aria-hidden="true" />
        </button>
      </div>
    </li>
  </ul>
</template>
