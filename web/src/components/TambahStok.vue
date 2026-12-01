<script setup>
import { computed, ref, watch } from 'vue'
import { PhWarning } from '@phosphor-icons/vue'
import { pratinjauStok } from '../lib/barangForm'
import { isiTambahStok, validasiTambahStok } from '../lib/stok'
import { useAuthStore } from '../stores/auth'
import KolomForm from './KolomForm.vue'
import LembarBawah from './LembarBawah.vue'
import Tombol from './Tombol.vue'

// Lembar kecil "+ Stok": jumlah saja. Dicatat sebagai barang masuk dengan harga modal yang sama.
const props = defineProps({ barang: Object })
const emit = defineEmits(['tutup', 'tersimpan'])
const auth = useAuthStore()

const jumlah = ref('')
const galat = ref({})
const galatServer = ref('')
const sibuk = ref(false)
let idEntri = crypto.randomUUID() // dipakai ulang saat "Coba lagi"; diganti setelah berhasil atau barang lain

watch(
  () => props.barang?.id,
  () => {
    jumlah.value = ''
    galat.value = {}
    galatServer.value = ''
    idEntri = crypto.randomUUID()
  },
)
const stokBaru = computed(() => (props.barang ? pratinjauStok(props.barang.stok, jumlah.value) : null))

async function simpan() {
  if (sibuk.value || !props.barang) return
  galat.value = validasiTambahStok(jumlah.value)
  if (Object.keys(galat.value).length) return
  sibuk.value = true
  galatServer.value = ''
  const r = await auth.kirim('barangMasuk', isiTambahStok({ id: idEntri, barang: props.barang, jumlahTeks: jumlah.value }))
  sibuk.value = false
  if (!r.ok) {
    galatServer.value = r.galat || 'Gagal menyimpan. Coba lagi.'
    return
  }
  emit('tersimpan', { id: props.barang.id, nama: props.barang.nama, stok: r.data.stok, harga_modal: r.data.harga_modal })
  idEntri = crypto.randomUUID()
  jumlah.value = ''
}
</script>

<template>
  <LembarBawah :buka="!!barang" :judul="barang ? `+ Stok: ${barang.nama}` : '+ Stok'" :kunci="sibuk" @tutup="emit('tutup')">
    <form v-if="barang" class="flex flex-col gap-4" novalidate @submit.prevent="simpan">
      <p class="angka text-sm text-muted">Stok sekarang {{ barang.stok }} {{ barang.satuan }}</p>
      <KolomForm v-model="jumlah" label="Jumlah yang ditambahkan" angka :maxlength="7" :galat="galat.jumlah" />
      <p v-if="stokBaru !== null" class="angka rounded-tombol bg-lime px-4 py-3 text-lg font-bold" role="status">Stok jadi {{ stokBaru }}</p>
      <p class="text-sm text-muted">Dicatat sebagai barang masuk. Harga modal tidak berubah.</p>
      <div v-if="galatServer" class="rounded-tombol border border-bad p-3 text-bad" role="alert">
        <p class="flex items-start gap-2 font-medium"><PhWarning :size="22" class="mt-0.5 shrink-0" aria-hidden="true" />{{ galatServer }}</p>
      </div>
      <Tombol type="submit" :disabled="sibuk">{{ sibuk ? 'Menyimpan…' : galatServer ? 'Coba lagi' : 'Simpan' }}</Tombol>
    </form>
  </LembarBawah>
</template>
