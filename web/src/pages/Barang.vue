<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PhArrowClockwise, PhCamera, PhDownloadSimple, PhTag, PhMagnifyingGlass, PhPlus, PhUploadSimple, PhWarningCircle } from '@phosphor-icons/vue'
import { useKelolaStore } from '../stores/kelola'
import { useKoneksiStore } from '../stores/koneksi'
import { unduhTeks } from '../lib/csv'
import { csvEkspor } from '../lib/impor'
import { saringKelola, statusStok } from '../lib/barang'
import { RE_KODE } from '../lib/kode'
import { formatRupiah } from '../lib/uang'
import { useMedia } from '../lib/media'
import { usePesan } from '../lib/pesan'
import Kerangka from '../components/Kerangka.vue'
import FormBarang from '../components/FormBarang.vue'
import KoreksiStok from '../components/KoreksiStok.vue'
import TambahStok from '../components/TambahStok.vue'
import LembarBawah from '../components/LembarBawah.vue'
import PitaPesan from '../components/PitaPesan.vue'
import Tombol from '../components/Tombol.vue'
import PemindaiKode from '../components/PemindaiKode.vue'

const kelola = useKelolaStore()
const koneksi = useKoneksiStore()
const desktop = useMedia('(min-width: 1024px)')
const { pesan, tampil } = usePesan()
const route = useRoute()
const router = useRouter()
const pemindai = ref(false)
const kodeAwal = ref([]) // kode dari pemindai untuk formulir barang baru

const kata = ref('')
const filter = ref('semua')
const pilihan = ref(null) // null | { id: string | null, kunci: number }  (id null = barang baru)
let kunci = 0
const tambahId = ref('') // lembar "+ Stok"
const koreksiId = ref('') // lembar "Koreksi stok"

const FILTER = [
  { nilai: 'semua', label: 'Semua' },
  { nilai: 'menipis', label: 'Menipis' },
  { nilai: 'habis', label: 'Habis' },
  { nilai: 'nonaktif', label: 'Nonaktif' },
]

onMounted(() => {
  kelola.muat()
  // Datang dari pemindai (Kasir atau Barang masuk) dengan kode yang belum dikenal: buka formulir barang baru berkode itu.
  const k = typeof route.query.kode === 'string' ? route.query.kode : ''
  if (k) {
    router.replace({ path: '/barang' })
    if (RE_KODE.test(k)) {
      kodeAwal.value = [k]
      buka(null)
    }
  }
})

const tampilan = computed(() => saringKelola(kelola.barang, kata.value, filter.value))
const barangDipilih = computed(() => (pilihan.value?.id ? kelola.cari(pilihan.value.id) : null))
const barangTambah = computed(() => (tambahId.value ? kelola.cari(tambahId.value) : null))
const barangKoreksi = computed(() => (koreksiId.value ? kelola.cari(koreksiId.value) : null))
const judulForm = computed(() => (pilihan.value?.id ? barangDipilih.value?.nama || 'Ubah barang' : 'Tambah barang'))

function buka(id) {
  if (id) kodeAwal.value = []
  pilihan.value = { id, kunci: ++kunci }
}
function tutup() {
  pilihan.value = null
  kodeAwal.value = []
}
// Pemindai sebagai alat cari: kode dikenal mengisi kolom cari dengan barangnya.
function dikenalKamera(b) {
  filter.value = b.aktif ? 'semua' : 'nonaktif'
  kata.value = b.nama
  pemindai.value = false
}
function terkaitKamera(b, kode) {
  kelola.terapkan(b)
  filter.value = b.aktif ? 'semua' : 'nonaktif'
  kata.value = b.nama
  pemindai.value = false
  tampil(`Kode ${kode} dikaitkan ke ${b.nama}.`)
}
function barangBaruDariKode(kode) {
  pemindai.value = false
  kodeAwal.value = [kode]
  buka(null)
}
function tersimpan(b, baru) {
  kelola.terapkan(b)
  tampil(baru ? `${b.nama} ditambahkan.` : `${b.nama} disimpan.`)
  tutup()
}
function stokTersimpan(e, koreksi) {
  if (koreksi) kelola.terapkanStok({ [e.id]: e.stok })
  else kelola.terapkanMasuk(e.id, e.stok, e.harga_modal)
  tampil(`${e.nama}: stok jadi ${e.stok}.`)
  tambahId.value = ''
  koreksiId.value = ''
}
function bukaKoreksi(b) {
  tutup()
  koreksiId.value = b.id
}
const mengekspor = ref(false)
// Ekspor selalu dari data server yang baru dimuat (semua kolom, termasuk id dan kode), jadi butuh koneksi.
async function ekspor() {
  if (mengekspor.value) return
  mengekspor.value = true
  const ok = await kelola.muat()
  mengekspor.value = false
  if (!ok) return tampil(kelola.galat || 'Gagal memuat daftar barang.')
  const tgl = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
  unduhTeks(`itungin-barang-${tgl}.csv`, csvEkspor(kelola.barang))
  tampil(`${kelola.barang.length} barang diekspor.`)
}
async function muatUlang() {
  const id = pilihan.value?.id
  await kelola.muat()
  if (id) buka(id)
}
</script>

<template>
  <Kerangka>
    <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section class="min-w-0 pb-4">
        <div class="flex items-center gap-2">
          <h1 class="sr-only">Barang</h1>
          <label class="relative min-w-0 flex-1">
            <span class="sr-only">Cari barang</span>
            <PhMagnifyingGlass :size="22" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input v-model="kata" type="search" placeholder="Cari barang" autocomplete="off" class="h-12 w-full rounded-tombol border border-line bg-white pr-3 pl-11 text-base" />
          </label>
          <button type="button" class="flex h-12 w-12 shrink-0 items-center justify-center rounded-tombol bg-white shadow-kartu" aria-label="Pindai kode dengan kamera" data-testid="buka-pindai" @click="pemindai = true">
            <PhCamera :size="22" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="flex h-12 w-12 shrink-0 items-center justify-center rounded-tombol bg-white shadow-kartu disabled:opacity-50"
            aria-label="Perbarui daftar barang"
            :disabled="kelola.memuat"
            @click="kelola.muat()"
          >
            <PhArrowClockwise :size="22" :class="kelola.memuat ? 'motion-safe:animate-spin' : ''" aria-hidden="true" />
          </button>
          <Tombol class="hidden shrink-0 items-center gap-2 lg:flex" @click="buka(null)"><PhPlus :size="20" aria-hidden="true" />Tambah barang</Tombol>
        </div>

        <div class="mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter barang">
          <button
            v-for="f in FILTER"
            :key="f.nilai"
            type="button"
            class="min-h-11 shrink-0 rounded-full px-4 text-sm font-medium"
            :class="filter === f.nilai ? 'bg-ink text-white' : 'bg-white text-ink shadow-kartu'"
            :aria-pressed="filter === f.nilai"
            @click="filter = f.nilai"
          >
            {{ f.label }}
          </button>
        </div>

        <div class="mt-2 flex flex-wrap items-center gap-2">
          <RouterLink to="/barang/label" class="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-medium shadow-kartu"><PhTag :size="18" aria-hidden="true" />Cetak label</RouterLink>
          <RouterLink to="/barang/impor" class="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-medium shadow-kartu"><PhUploadSimple :size="18" aria-hidden="true" />Impor CSV</RouterLink>
          <button type="button" class="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-medium shadow-kartu disabled:opacity-50" :disabled="!koneksi.tersambung || mengekspor || kelola.memuat" data-uji="ekspor" @click="ekspor">
            <PhDownloadSimple :size="18" aria-hidden="true" />Ekspor CSV
          </button>
          <span v-if="!koneksi.tersambung" class="text-sm text-muted">Ekspor butuh koneksi.</span>
        </div>

        <div v-if="!kelola.sudahMuat && kelola.memuat" class="mt-4 flex flex-col gap-2" aria-busy="true">
          <div v-for="i in 6" :key="i" class="h-[72px] rounded-kartu bg-line/60 motion-safe:animate-pulse"></div>
        </div>
        <div v-else-if="!kelola.sudahMuat" class="mt-4 rounded-kartu bg-white p-6 text-center shadow-kartu" role="alert">
          <p class="font-medium text-bad">{{ kelola.galat || 'Daftar barang belum dimuat.' }}</p>
          <Tombol class="mt-3" @click="kelola.muat()">Coba lagi</Tombol>
        </div>
        <div v-else-if="!kelola.barang.length" class="mt-4 rounded-kartu bg-white p-6 text-center shadow-kartu">
          <p class="font-judul text-lg font-bold">Belum ada barang</p>
          <p class="mt-1 text-muted">Tambahkan barang pertamamu supaya bisa dijual di Kasir.</p>
          <Tombol class="mt-3" @click="buka(null)">Tambah barang pertama</Tombol>
        </div>
        <p v-else-if="!tampilan.length" class="mt-4 rounded-kartu bg-white p-6 text-center text-muted shadow-kartu">
          Tidak ada barang untuk filter ini.
        </p>

        <ul v-else class="mt-4 flex flex-col gap-2">
          <li class="hidden grid-cols-[minmax(0,1fr)_110px_110px_130px] gap-3 px-4 text-sm font-medium text-muted lg:grid" aria-hidden="true">
            <span>Nama</span><span class="text-right">Harga jual</span><span class="text-right">Modal</span><span class="text-right">Stok</span>
          </li>
          <li v-for="b in tampilan" :key="b.id" class="flex items-stretch gap-2">
            <button
              type="button"
              class="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-kartu bg-white p-4 text-left shadow-kartu lg:grid-cols-[minmax(0,1fr)_110px_110px_130px]"
              :class="pilihan?.id === b.id ? 'ring-2 ring-blue' : ''"
              :aria-label="`${b.nama}, ${formatRupiah(b.harga_jual)}, stok ${b.stok}${b.aktif ? '' : ', nonaktif'}`"
              @click="buka(b.id)"
            >
              <span class="min-w-0">
                <span class="block truncate font-medium" :class="b.aktif ? '' : 'text-muted'">{{ b.nama }}</span>
                <span class="block truncate text-sm text-muted">{{ [b.kategori, b.satuan].filter(Boolean).join(' · ') }}</span>
              </span>
              <span class="angka text-right font-bold lg:order-none">{{ formatRupiah(b.harga_jual) }}</span>
              <span class="angka hidden text-right text-muted lg:block">{{ formatRupiah(b.harga_modal) }}</span>
              <span class="col-span-2 flex flex-wrap items-center gap-2 text-sm lg:col-span-1 lg:justify-end">
                <span v-if="!b.aktif" class="rounded-full bg-paper px-2 py-0.5 font-medium text-muted">Nonaktif</span>
                <span v-else-if="statusStok(b) === 'habis'" class="inline-flex items-center gap-1 font-bold text-bad">
                  <PhWarningCircle :size="16" aria-hidden="true" />Habis ({{ b.stok }})
                </span>
                <span v-else-if="statusStok(b) === 'menipis'" class="inline-flex items-center gap-1 font-medium text-warn">
                  <span class="h-2 w-2 rounded-full bg-warn" aria-hidden="true"></span>Menipis · {{ b.stok }}
                </span>
                <span v-else class="angka text-muted">Stok {{ b.stok }}</span>
              </span>
            </button>
            <button
              type="button"
              class="flex w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-kartu bg-white text-xs font-bold text-blue shadow-kartu"
              :aria-label="`Tambah stok ${b.nama}`"
              @click="tambahId = b.id"
            >
              <PhPlus :size="20" aria-hidden="true" />Stok
            </button>
          </li>
        </ul>
      </section>

      <!-- Desktop: formulir di panel kanan -->
      <aside v-if="desktop" class="sticky top-20 max-h-[calc(100dvh-6.5rem)] self-start overflow-y-auto rounded-kartu bg-white p-4 shadow-kartu" aria-label="Formulir barang">
        <template v-if="pilihan">
          <h2 class="mb-3 truncate font-judul text-lg font-bold">{{ judulForm }}</h2>
          <FormBarang :key="pilihan.kunci" :barang="barangDipilih" :kategori="kelola.kategori" :kode-awal="kodeAwal" @tersimpan="tersimpan" @muat-ulang="muatUlang" @koreksi="bukaKoreksi" @kode-berubah="kelola.terapkan($event)" />
        </template>
        <p v-else class="py-8 text-center text-muted">Pilih barang di daftar atau tambah barang baru.</p>
      </aside>
    </div>

    <!-- HP: tombol tambah mengambang dan formulir dari bawah -->
    <button
      v-if="!desktop"
      type="button"
      class="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex h-14 items-center gap-2 rounded-full bg-blue px-5 font-bold text-white shadow-kartu"
      @click="buka(null)"
    >
      <PhPlus :size="22" aria-hidden="true" />Tambah
    </button>
    <LembarBawah v-if="!desktop" :buka="!!pilihan" :judul="judulForm" @tutup="tutup">
      <FormBarang v-if="pilihan" :key="pilihan.kunci" :barang="barangDipilih" :kategori="kelola.kategori" :kode-awal="kodeAwal" @tersimpan="tersimpan" @muat-ulang="muatUlang" @koreksi="bukaKoreksi" @kode-berubah="kelola.terapkan($event)" />
    </LembarBawah>
    <TambahStok :barang="barangTambah" @tutup="tambahId = ''" @tersimpan="stokTersimpan($event, false)" />
    <KoreksiStok :barang="barangKoreksi" @tutup="koreksiId = ''" @tersimpan="stokTersimpan($event, true)" @muat-ulang="kelola.muat()" />

    <PemindaiKode :buka="pemindai" :barang="kelola.barang" @tutup="pemindai = false" @dikenal="dikenalKamera" @terkait="terkaitKamera" @baru="barangBaruDariKode" @info="tampil" />
    <PitaPesan :teks="pesan" />
  </Kerangka>
</template>
