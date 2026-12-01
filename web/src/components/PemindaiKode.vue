<script setup>
import { computed, ref } from 'vue'
import { useKoneksiStore } from '../stores/koneksi'
import { cocokKodePindai, pesanKode } from '../lib/kode'
import { bunyiBip } from '../lib/pindai'
import LembarPindai from './LembarPindai.vue'
import KodeBelumDikenal from './KodeBelumDikenal.vue'

// Pemindai kamera lengkap untuk satu layar: lembar kamera + panel "Kode belum dikenal". Layar induk memutuskan apa yang
// dilakukan dengan barang yang ketemu (`dikenal`), barang yang baru dikaitkan (`terkait`), dan barang baru (`baru`).
const props = defineProps({ buka: Boolean, barang: { type: Array, default: () => [] } })
const emit = defineEmits(['tutup', 'dikenal', 'terkait', 'baru', 'info'])
const koneksi = useKoneksiStore()
const takDikenal = ref('')
const jeda = computed(() => !!takDikenal.value)

function saatKode(teks) {
  const kode = String(teks).trim()
  if (!kode || takDikenal.value) return
  const b = cocokKodePindai(props.barang, kode)
  if (b) {
    bunyiBip()
    navigator.vibrate?.(15)
    emit('dikenal', b, kode)
    return
  }
  const salah = pesanKode(kode)
  if (salah) return emit('info', `Kode tidak bisa dipakai: ${salah.toLowerCase()}.`)
  if (koneksi.luringSekarang()) return emit('info', 'Kode belum dikenal. Mengaitkan kode butuh internet, cari barangnya lewat nama.')
  bunyiBip()
  takDikenal.value = kode
}
function terkait(b) {
  const kode = takDikenal.value
  takDikenal.value = ''
  emit('terkait', b, kode)
}
function baru() {
  const kode = takDikenal.value
  takDikenal.value = ''
  emit('baru', kode)
}
</script>

<template>
  <LembarPindai :buka="buka" :jeda="jeda" @tutup="emit('tutup')" @kode="saatKode" />
  <KodeBelumDikenal :kode="takDikenal" :barang="barang" @tutup="takDikenal = ''" @terkait="terkait" @baru="baru" />
</template>
