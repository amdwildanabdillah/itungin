<script setup>
import { computed } from 'vue'
import { code128, pathCode128 } from '../lib/code128'
import { potongNama } from '../lib/label'
import { formatRupiah } from '../lib/uang'

// Satu label: nama (dipotong), batang Code 128 sebagai SVG, kode terbaca manusia, dan harga bila diminta.
// Ukuran mengikuti tata letak `t` (milimeter), jadi tampilan layar dan hasil cetak sama.
const props = defineProps({
  nama: { type: String, default: '' },
  kode: { type: String, default: '' },
  harga: { type: Number, default: null }, // null = tanpa harga
  t: { type: Object, required: true },
})
const b = computed(() => {
  try {
    return props.kode ? code128(props.kode) : null
  } catch {
    return null
  }
})
const d = computed(() => (b.value ? pathCode128(b.value, 1) : ''))
const gaya = computed(() => ({ width: `${props.t.lebar}mm`, height: `${props.t.tinggi}mm` }))
</script>

<template>
  <div class="label-kode" :style="gaya" data-testid="label-kode">
    <p class="label-nama" :style="{ fontSize: `${t.huruf.nama}pt` }">{{ potongNama(nama, t.nama_maks) }}</p>
    <svg v-if="b" :viewBox="`0 0 ${b.modul} 1`" preserveAspectRatio="none" class="label-batang" :style="{ height: `${t.batang}mm` }" shape-rendering="crispEdges" role="img" :aria-label="`Kode batang ${kode}`">
      <path :d="d" fill="#000" />
    </svg>
    <p class="label-kode-teks" :style="{ fontSize: `${t.huruf.kode}pt` }">{{ kode }}</p>
    <p v-if="harga !== null" class="label-harga" :style="{ fontSize: `${t.huruf.harga}pt` }">{{ formatRupiah(harga) }}</p>
  </div>
</template>

<style>
.label-kode { box-sizing: border-box; padding: 1.2mm 2mm; display: flex; flex-direction: column; align-items: stretch; justify-content: center; gap: 0.4mm; overflow: hidden; background: #fff; color: #000; text-align: center; }
.label-nama { font-weight: 700; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: clip; }
.label-batang { display: block; width: 100%; }
.label-kode-teks { font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; line-height: 1.1; letter-spacing: 0.04em; }
.label-harga { font-weight: 700; line-height: 1.1; }
</style>
