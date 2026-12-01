<script setup>
import { computed, ref, watch } from 'vue'
import { PhWarning } from '@phosphor-icons/vue'
import { BATAS_ALASAN, isiKoreksi, selisihKoreksi, tandaiSelisih, validasiKoreksi } from '../lib/stok'
import { useAuthStore } from '../stores/auth'
import KolomForm from './KolomForm.vue'
import LembarBawah from './LembarBawah.vue'
import Tombol from './Tombol.vue'

// Koreksi stok: stok yang benar + alasan WAJIB. Tercatat di riwayat dengan stok sebelum dan sesudah.
const props = defineProps({ barang: Object })
const emit = defineEmits(['tutup', 'tersimpan', 'muatUlang'])
const auth = useAuthStore()

const stokBaru = ref('')
const alasan = ref('')
const galat = ref({})
const galatServer = ref('')
const konflik = ref(false)
const sibuk = ref(false)
let idEntri = crypto.randomUUID()

watch(
  () => props.barang?.id,
  () => {
    stokBaru.value = props.barang ? String(props.barang.stok) : ''
    alasan.value = ''
    galat.value = {}
    galatServer.value = ''
    konflik.value = false
    idEntri = crypto.randomUUID()
  },
  { immediate: true },
)
const selisih = computed(() => (props.barang ? selisihKoreksi(props.barang.stok, stokBaru.value) : null))

async function simpan() {
  if (sibuk.value || !props.barang) return
  galat.value = validasiKoreksi({ stokBaruTeks: stokBaru.value, alasan: alasan.value }, props.barang.stok)
  if (Object.keys(galat.value).length) return
  sibuk.value = true
  galatServer.value = ''
  konflik.value = false
  const r = await auth.kirim('koreksiStok', isiKoreksi({ id: idEntri, barang: props.barang, stokBaruTeks: stokBaru.value, alasan: alasan.value }))
  sibuk.value = false
  if (!r.ok) {
    galatServer.value = r.galat || 'Gagal menyimpan. Coba lagi.'
    konflik.value = r.data?.stokSekarang !== undefined
    if (r.data?.kolom && r.data.kolom in galat.value === false) galat.value = { [r.data.kolom]: r.galat }
    return
  }
  emit('tersimpan', { id: props.barang.id, nama: props.barang.nama, stok: r.data.stok })
  idEntri = crypto.randomUUID()
}
</script>

<template>
  <LembarBawah :buka="!!barang" :judul="barang ? `Koreksi stok: ${barang.nama}` : 'Koreksi stok'" :kunci="sibuk" @tutup="emit('tutup')">
    <form v-if="barang" class="flex flex-col gap-4" novalidate @submit.prevent="simpan">
      <p class="angka text-sm text-muted">Stok di sistem sekarang {{ barang.stok }} {{ barang.satuan }}</p>
      <KolomForm v-model="stokBaru" label="Stok yang benar" angka :maxlength="10" :galat="galat.stok_baru" />
      <p v-if="selisih !== null && selisih !== 0" class="angka rounded-tombol bg-white px-4 py-3 font-bold shadow-kartu" role="status">Selisih {{ tandaiSelisih(selisih) }}</p>
      <KolomForm v-model="alasan" label="Alasan koreksi (wajib)" :maxlength="BATAS_ALASAN.maks" placeholder="Misalnya: hitung fisik, barang rusak" :galat="galat.alasan" />
      <p class="text-sm text-muted">Koreksi tercatat di riwayat barang masuk, lengkap dengan alasannya.</p>
      <div v-if="galatServer" class="rounded-tombol border border-bad p-3 text-bad" role="alert">
        <p class="flex items-start gap-2 font-medium"><PhWarning :size="22" class="mt-0.5 shrink-0" aria-hidden="true" />{{ galatServer }}</p>
        <Tombol v-if="konflik" varian="kedua" class="mt-2" type="button" @click="emit('muatUlang')">Muat ulang</Tombol>
      </div>
      <Tombol type="submit" :disabled="sibuk">{{ sibuk ? 'Menyimpan…' : galatServer && !konflik ? 'Coba lagi' : 'Simpan koreksi' }}</Tombol>
    </form>
  </LembarBawah>
</template>
