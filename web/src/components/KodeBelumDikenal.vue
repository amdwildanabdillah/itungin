<script setup>
import { computed, ref, watch } from 'vue'
import { PhMagnifyingGlass } from '@phosphor-icons/vue'
import { useAuthStore } from '../stores/auth'
import { saring } from '../lib/barang'
import LembarBawah from './LembarBawah.vue'

// Kode yang dipindai atau diketik tapi belum dikenal: pilih barangnya, lalu kode dikaitkan (kaitkanKode) dan langsung dikenali.
// Butuh online (menulis data induk). Saat offline induk hanya menampilkan pesan dan tidak membuka lembar ini.
const props = defineProps({ kode: { type: String, default: '' }, barang: { type: Array, default: () => [] } })
const emit = defineEmits(['tutup', 'terkait', 'baru'])
const auth = useAuthStore()
const kata = ref('')
const sibuk = ref(false)
const galat = ref('')

watch(
  () => props.kode,
  () => {
    kata.value = ''
    galat.value = ''
  },
)
// Hanya barang yang masih punya tempat (kurang dari 5 kode) yang bisa dipilih.
const pilihan = computed(() => saring(props.barang, kata.value, '').filter((b) => (b.kode || []).length < 5).slice(0, 30))

async function pilih(b) {
  if (sibuk.value) return
  sibuk.value = true
  galat.value = ''
  const r = await auth.kirim('kaitkanKode', { id_barang: b.id, kode: props.kode })
  sibuk.value = false
  if (r.ok) emit('terkait', r.data.barang)
  else galat.value = r.galat || 'Gagal mengaitkan kode. Coba lagi.'
}
</script>

<template>
  <LembarBawah :buka="!!kode" judul="Kode belum dikenal" :kunci="sibuk" @tutup="emit('tutup')">
    <div class="flex flex-col gap-3" data-testid="kode-belum-dikenal">
      <p>Kode <span class="angka font-bold break-all" data-testid="kode-baru">{{ kode }}</span> belum terdaftar. Pilih barangnya, lalu kode ini dikenali mulai sekarang.</p>
      <label class="relative block">
        <span class="sr-only">Cari barang untuk kode ini</span>
        <PhMagnifyingGlass :size="22" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input v-model="kata" type="search" placeholder="Cari nama barang" autocomplete="off" class="h-12 w-full rounded-tombol border border-line bg-white pr-3 pl-11 text-base" />
      </label>
      <p v-if="galat" class="rounded-tombol border border-bad bg-white p-3 text-sm font-medium text-bad" role="alert">{{ galat }}</p>
      <p v-if="!pilihan.length" class="text-sm text-muted">Tidak ada barang yang cocok.</p>
      <ul v-else class="flex max-h-64 flex-col gap-1 overflow-y-auto" aria-label="Pilih barang">
        <li v-for="b in pilihan" :key="b.id">
          <button type="button" class="flex min-h-12 w-full items-center justify-between gap-3 rounded-tombol bg-paper px-3 text-left disabled:opacity-50" :disabled="sibuk" @click="pilih(b)">
            <span class="min-w-0 truncate font-medium">{{ b.nama }}</span>
            <span class="angka shrink-0 text-sm text-muted">stok {{ b.stok }}</span>
          </button>
        </li>
      </ul>
      <!-- Barang baru hanya bisa dibuat pemilik (formulir ada di menu Barang). -->
      <button v-if="auth.pemilik" type="button" class="min-h-12 rounded-tombol bg-white font-bold text-blue shadow-kartu" :disabled="sibuk" data-testid="kode-barang-baru" @click="emit('baru')">Tambah barang baru dengan kode ini</button>
      <button type="button" class="min-h-12 rounded-tombol font-bold text-blue" :disabled="sibuk" @click="emit('tutup')">Lewati</button>
    </div>
  </LembarBawah>
</template>
