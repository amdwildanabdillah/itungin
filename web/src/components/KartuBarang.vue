<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { formatRupiah } from '../lib/uang'
import { indeksWarna, inisial, statusStok } from '../lib/barang'

const props = defineProps({ barang: { type: Object, required: true }, jumlah: { type: Number, default: 0 } })
const emit = defineEmits(['ketuk', 'tahan'])

// Pasangan latar dan teks dengan kontras di atas 4,5 : 1.
const WARNA = [
  'bg-[#dbe4ff] text-[#1a3fd1]',
  'bg-[#e4f5b8] text-[#3a5200]',
  'bg-[#ffe3c2] text-[#7a3d00]',
  'bg-[#fcdada] text-[#9b1c1c]',
  'bg-[#d4efe9] text-[#00594d]',
]
const status = computed(() => statusStok(props.barang))
const warna = computed(() => WARNA[indeksWarna(props.barang.nama, WARNA.length)])

// Ketuk menambah 1. Tahan lama membuka pengatur jumlah.
let pewaktu = null
let sudahTahan = false
function mulai() {
  sudahTahan = false
  pewaktu = setTimeout(() => {
    sudahTahan = true
    emit('tahan')
  }, 450)
}
function batal() {
  clearTimeout(pewaktu)
}
function klik() {
  if (sudahTahan) {
    sudahTahan = false
    return
  }
  emit('ketuk')
}
onBeforeUnmount(batal)
</script>

<template>
  <button
    type="button"
    class="relative flex min-h-[104px] w-full select-none flex-col items-start gap-1 rounded-kartu bg-white p-3 text-left shadow-kartu"
    :class="[jumlah > 0 ? 'ring-2 ring-blue' : '', status === 'habis' ? 'opacity-60' : '']"
    :aria-label="`${barang.nama}, ${formatRupiah(barang.harga_jual)}, ${
      status === 'habis' ? 'stok habis' : 'sisa ' + barang.stok
    }${jumlah ? ', di keranjang ' + jumlah : ''}`"
    @pointerdown="mulai"
    @pointerup="batal"
    @pointerleave="batal"
    @pointercancel="batal"
    @contextmenu.prevent
    @click="klik"
  >
    <span class="flex h-8 w-8 items-center justify-center rounded-full font-judul text-base font-bold" :class="warna" aria-hidden="true">
      {{ inisial(barang.nama) }}
    </span>
    <span class="line-clamp-2 w-full break-words text-sm font-medium leading-snug">{{ barang.nama }}</span>
    <span class="angka mt-auto text-base font-bold">{{ formatRupiah(barang.harga_jual) }}</span>
    <span class="flex items-center gap-1.5 text-xs text-muted">
      <template v-if="status === 'habis'"><span class="font-bold text-bad">Habis</span></template>
      <template v-else>
        <span v-if="status === 'menipis'" class="h-2 w-2 rounded-full bg-warn" aria-hidden="true"></span>
        <span :class="status === 'menipis' ? 'font-medium text-warn' : ''">
          Sisa {{ barang.stok }}<template v-if="status === 'menipis'"> · menipis</template>
        </span>
      </template>
    </span>
    <span
      v-if="jumlah > 0"
      class="angka absolute top-2 right-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-blue px-1.5 text-sm font-bold text-white"
      aria-hidden="true"
    >
      {{ jumlah }}
    </span>
  </button>
</template>
