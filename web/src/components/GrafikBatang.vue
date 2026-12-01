<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { skalaSumbu, tinggiBatang } from '../lib/dashboard'

// Grafik batang SVG buatan sendiri, satu seri. Batang maksimal 24 px, ujung atas membulat 4 px, celah antarbatang
// 2 px, grid tipis. Dapat disentuh/diseret, atau dijelajahi dengan tombol panah; angkanya tampil di baris bacaan.
const props = defineProps({
  // [{ kunci, label, tampilLabel, nilai, teks (bacaan), labelPenuh, nilaiTeks (tabel) }]
  data: { type: Array, required: true },
  judul: { type: String, required: true },
  ringkasan: { type: String, required: true }, // untuk pembaca layar
  formatSumbu: { type: Function, default: (n) => String(n) },
  bulat: Boolean, // sumbu hitungan: tanpa desimal
  namaKategori: { type: String, default: 'Hari' },
  namaNilai: { type: String, default: 'Nilai' },
  tinggi: { type: Number, default: 160 },
  awal: { type: String, default: 'akhir' }, // batang yang terpilih saat dibuka: 'akhir' atau 'puncak'
})

const KIRI = 44
const ATAS = 8
const BAWAH = 24
const kotak = ref(null)
const lebar = ref(0)
let pengamat

onMounted(() => {
  lebar.value = kotak.value.clientWidth
  pengamat = new ResizeObserver(([e]) => (lebar.value = Math.round(e.contentRect.width)))
  pengamat.observe(kotak.value)
})
onBeforeUnmount(() => pengamat?.disconnect())

function indeksAwal() {
  const n = props.data.length
  if (props.awal === 'puncak' && n) {
    let puncak = 0
    props.data.forEach((d, i) => {
      if (d.nilai > props.data[puncak].nilai) puncak = i
    })
    return puncak
  }
  return Math.max(0, n - 1)
}
const terpilih = ref(indeksAwal())
// Data berganti (periode lain, muat ulang): kembali ke batang awal.
watch(() => props.data.map((d) => d.nilai).join(','), () => (terpilih.value = indeksAwal()))

const sumbu = computed(() => skalaSumbu(Math.max(0, ...props.data.map((d) => d.nilai)), props.bulat))
const slot = computed(() => (props.data.length ? Math.max(0, lebar.value - KIRI) / props.data.length : 0))
const lebarBatang = computed(() => Math.max(2, Math.min(24, Math.floor(slot.value) - 2)))
const dasar = computed(() => ATAS + props.tinggi)

const batang = computed(() =>
  props.data.map((d, i) => {
    const h = tinggiBatang(d.nilai, sumbu.value.atas, props.tinggi)
    const w = lebarBatang.value
    const x = Math.round(KIRI + slot.value * (i + 0.5) - w / 2)
    const y = dasar.value - h
    const r = Math.min(4, h, w / 2)
    // ujung atas membulat, dasar rata
    const path = h
      ? `M${x},${dasar.value}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${dasar.value}Z`
      : ''
    const cx = KIRI + slot.value * (i + 0.5)
    // Label di batang paling kanan dirapatkan ke tepi supaya tidak terpotong.
    return { i, d, path, cx, ujung: i === props.data.length - 1 && cx + 24 > lebar.value }
  }),
)
const garis = computed(() =>
  sumbu.value.ticks.map((t) => ({ t, y: dasar.value - (t / sumbu.value.atas) * props.tinggi })),
)

function pilihDariPosisi(e) {
  if (!slot.value) return
  const r = e.currentTarget.getBoundingClientRect()
  const i = Math.floor((e.clientX - r.left - KIRI) / slot.value)
  terpilih.value = Math.min(props.data.length - 1, Math.max(0, i))
}
function tombol(e) {
  const n = props.data.length
  const peta = { ArrowLeft: terpilih.value - 1, ArrowRight: terpilih.value + 1, Home: 0, End: n - 1 }
  if (!(e.key in peta)) return
  e.preventDefault()
  terpilih.value = Math.min(n - 1, Math.max(0, peta[e.key]))
}
</script>

<template>
  <figure class="m-0">
    <p class="angka min-h-6 text-sm font-medium" aria-live="polite">{{ data[terpilih]?.teks }}</p>
    <div
      ref="kotak"
      class="relative mt-1 select-none outline-none focus-visible:ring-2 focus-visible:ring-blue"
      style="touch-action: pan-y"
      role="group"
      tabindex="0"
      :aria-label="`${judul}. Gunakan tombol panah kiri dan kanan untuk memilih batang.`"
      @pointermove="pilihDariPosisi"
      @pointerdown="pilihDariPosisi"
      @keydown="tombol"
    >
      <svg
        v-if="lebar"
        :width="lebar"
        :height="ATAS + tinggi + BAWAH"
        :viewBox="`0 0 ${lebar} ${ATAS + tinggi + BAWAH}`"
        aria-hidden="true"
        class="block"
      >
        <g v-for="g in garis" :key="g.t">
          <line :x1="KIRI" :x2="lebar" :y1="g.y" :y2="g.y" class="stroke-line" stroke-width="1" />
          <text :x="KIRI - 6" :y="g.y + 4" text-anchor="end" class="angka fill-muted" font-size="11">{{ formatSumbu(g.t) }}</text>
        </g>
        <path
          v-for="b in batang"
          :key="b.d.kunci"
          :d="b.path"
          :class="b.i === terpilih ? 'fill-ink' : 'fill-blue'"
        />
        <text
          v-for="b in batang"
          :key="'l' + b.d.kunci"
          v-show="b.d.tampilLabel"
          :x="b.ujung ? lebar : b.cx"
          :y="dasar + 17"
          :text-anchor="b.ujung ? 'end' : 'middle'"
          font-size="11"
          :class="b.i === terpilih ? 'fill-ink font-bold' : 'fill-muted'"
        >
          {{ b.d.label }}
        </text>
      </svg>
    </div>
    <p class="sr-only">{{ ringkasan }}</p>
    <details class="mt-2 text-sm">
      <summary class="flex min-h-11 cursor-pointer items-center font-medium text-blue">Lihat sebagai tabel</summary>
      <div class="max-h-64 overflow-auto">
        <table class="w-full">
          <caption class="sr-only">{{ judul }}</caption>
          <thead>
            <tr class="text-left text-muted"><th class="py-1 pr-3 font-medium">{{ namaKategori }}</th><th class="py-1 text-right font-medium">{{ namaNilai }}</th></tr>
          </thead>
          <tbody>
            <tr v-for="d in data" :key="d.kunci" class="border-t border-line">
              <td class="py-1 pr-3">{{ d.labelPenuh }}</td>
              <td class="angka py-1 text-right">{{ d.nilaiTeks }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>
  </figure>
</template>
