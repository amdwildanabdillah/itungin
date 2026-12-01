<script setup>
import { ref, useId } from 'vue'
import { PhX } from '@phosphor-icons/vue'
import { MAKS_KODE, pesanKode } from '../lib/kode'

// Daftar kode satu barang + kolom tambah. Scanner fisik bisa mengetik langsung di sini (Enter menambah, bukan menyimpan formulir).
// Induk yang menyimpan: `tambah` dan `lepas` dikirim ke induk (barang baru: hanya daftar lokal; barang lama: ke server).
const props = defineProps({
  daftar: { type: Array, default: () => [] },
  bisaLepas: { type: Boolean, default: true },
  sibuk: Boolean,
  galat: String, // galat dari server
})
const emit = defineEmits(['tambah', 'lepas'])
const id = useId()
const isi = ref('')
const pesan = ref('')

function tambah() {
  if (props.sibuk) return
  pesan.value = pesanKode(isi.value, props.daftar)
  if (pesan.value) return
  emit('tambah', isi.value.trim())
  isi.value = ''
}
function bersihkanPesan() {
  pesan.value = ''
}
defineExpose({ kosongkan: () => (isi.value = '') })
</script>

<template>
  <div data-testid="kolom-kode">
    <label :for="id" class="text-sm font-medium">Kode barang <span class="font-normal text-muted">(barcode, boleh sampai {{ MAKS_KODE }})</span></label>
    <ul v-if="daftar.length" class="mt-2 flex flex-wrap gap-2" aria-label="Kode barang">
      <li v-for="k in daftar" :key="k" class="angka flex min-h-11 items-center gap-1 rounded-full bg-paper pr-1 pl-3 text-sm">
        <span class="break-all">{{ k }}</span>
        <button
          v-if="bisaLepas"
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-full text-muted disabled:opacity-50"
          :aria-label="`Lepas kode ${k}`"
          :disabled="sibuk"
          @click="emit('lepas', k)"
        >
          <PhX :size="16" aria-hidden="true" />
        </button>
      </li>
    </ul>
    <div class="mt-2 flex gap-2">
      <input
        :id="id"
        v-model="isi"
        type="text"
        inputmode="text"
        autocomplete="off"
        autocapitalize="off"
        maxlength="40"
        placeholder="Ketik atau pindai kode"
        class="angka h-12 min-w-0 flex-1 rounded-tombol border border-line bg-white px-3 text-base"
        :aria-invalid="!!pesan"
        @keydown.enter.prevent="tambah"
        @input="bersihkanPesan"
      />
      <button type="button" class="min-h-12 shrink-0 rounded-tombol bg-white px-4 font-bold text-blue shadow-kartu disabled:opacity-50" :disabled="sibuk || daftar.length >= MAKS_KODE" @click="tambah">
        Tambah
      </button>
    </div>
    <p v-if="pesan || galat" class="mt-1 text-sm text-bad" role="alert">{{ pesan || galat }}</p>
  </div>
</template>
