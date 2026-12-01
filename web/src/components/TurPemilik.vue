<script setup>
import { onMounted } from 'vue'
import { LANGKAH_TUR } from '../lib/tur'
import { useAuthStore } from '../stores/auth'
import { useTurStore } from '../stores/tur'
import LembarBawah from './LembarBawah.vue'
import Tombol from './Tombol.vue'

// Tur 3 langkah untuk Pemilik. Muncul otomatis sekali per perangkat; tidak pernah untuk Kasir.
const auth = useAuthStore()
const tur = useTurStore()
onMounted(() => tur.periksaAwal(auth.pemilik))
</script>

<template>
  <LembarBawah v-if="auth.pemilik" :buka="tur.terbuka" :judul="LANGKAH_TUR[tur.langkah].judul" @tutup="tur.selesai()">
    <div class="flex flex-col gap-4">
      <p class="text-sm text-muted" data-testid="tur-posisi">Langkah {{ tur.langkah + 1 }} dari {{ tur.jumlah }}</p>
      <p class="text-base" data-testid="tur-isi">{{ LANGKAH_TUR[tur.langkah].isi }}</p>
      <div class="flex justify-center gap-2" aria-hidden="true">
        <span v-for="(l, i) in LANGKAH_TUR" :key="i" class="h-2 w-2 rounded-full" :class="i === tur.langkah ? 'bg-blue' : 'bg-line'"></span>
      </div>
    </div>
    <template #kaki>
      <div class="flex flex-col gap-2">
        <Tombol @click="tur.lanjut()">{{ tur.adaLanjut ? 'Lanjut' : 'Selesai' }}</Tombol>
        <div class="flex gap-2">
          <Tombol v-if="tur.langkah > 0" varian="kedua" class="flex-1" @click="tur.kembali()">Kembali</Tombol>
          <Tombol v-if="tur.adaLanjut" varian="kedua" class="flex-1" @click="tur.selesai()">Lewati</Tombol>
        </div>
      </div>
    </template>
  </LembarBawah>
</template>
