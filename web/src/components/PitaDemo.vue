<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { penyimpanan } from '../lib/gudang'
import { AWALAN } from '../lib/simpanLokal'
import { useAuthStore } from '../stores/auth'
import Konfirmasi from './Konfirmasi.vue'

// Pita di atas halaman saat aplikasi berjalan sebagai demo (VITE_MODE_DEMO=true). Reset hanya untuk Pemilik.
const modeDemo = import.meta.env.VITE_MODE_DEMO === 'true'
const auth = useAuthStore()
const router = useRouter()
const tanya = ref(false)
const sibuk = ref(false)
const galat = ref('')
const batasTercapai = computed(() => auth.batasDemoMs && Date.now() - auth.batasDemoMs < 60 * 60 * 1000)

async function reset() {
  sibuk.value = true
  galat.value = ''
  const r = await auth.kirim('resetDemo')
  sibuk.value = false
  if (!r.ok) {
    galat.value = r.galat || 'Reset gagal. Coba lagi.'
    return
  }
  tanya.value = false
  // Data lama sudah tidak ada di server: buang antrean lokal yang merujuk shift lama, lalu kembali ke layar Masuk.
  await penyimpanan.hapusAwalan(AWALAN.antrean).catch(() => {})
  auth.keluar()
  router.replace('/masuk')
}
</script>

<template>
  <div v-if="modeDemo && auth.masuk" class="mx-4 mb-3 rounded-tombol border border-line bg-white px-3 py-2 text-sm shadow-kartu lg:mx-6" role="status">
    <div class="flex items-center gap-3">
      <span class="min-w-0 flex-1 font-medium">Mode demo, data contoh</span>
      <button v-if="auth.pemilik" type="button" class="min-h-10 shrink-0 rounded-tombol px-3 font-bold underline" @click="tanya = true">Reset</button>
    </div>
    <p v-if="batasTercapai" class="mt-1 font-medium text-warn">Batas demo tercapai, coba lagi nanti.</p>
    <p v-if="galat" class="mt-1 text-bad" role="alert">{{ galat }}</p>
    <Konfirmasi
      :buka="tanya"
      judul="Reset data demo?"
      pesan="Semua penjualan dan perubahanmu hilang dan data contoh kembali seperti awal. Kamu akan kembali ke layar Masuk."
      label-ya="Reset"
      :sibuk="sibuk"
      @ya="reset"
      @batal="tanya = false"
    />
  </div>
</template>
