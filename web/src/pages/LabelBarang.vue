<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { PhArrowLeft, PhMagnifyingGlass, PhPrinter } from '@phosphor-icons/vue'
import { useAuthStore } from '../stores/auth'
import { useKelolaStore } from '../stores/kelola'
import { useKoneksiStore } from '../stores/koneksi'
import { MAKS_SALINAN, TATA_LETAK, bagiLembar, jumlahLembar, kodeCetak, labelPerLembar, susunLabel } from '../lib/label'
import { saringKelola } from '../lib/barang'
import { usePesan } from '../lib/pesan'
import Kerangka from '../components/Kerangka.vue'
import LabelKode from '../components/LabelKode.vue'
import PitaPesan from '../components/PitaPesan.vue'
import Tombol from '../components/Tombol.vue'

const auth = useAuthStore()
const kelola = useKelolaStore()
const koneksi = useKoneksiStore()
const { pesan, tampil } = usePesan()

const kata = ref('')
const dipilih = ref(new Set())
const tataId = ref('a4-3x8')
const denganHarga = ref(false)
const salinan = ref(1)
const sibuk = ref(false)
const galat = ref('')
const awalSelesai = ref(false)
const TAMPIL_MAKS = 100

const t = computed(() => TATA_LETAK[tataId.value])

onMounted(async () => {
  await kelola.muat()
  // Bawaan: barang aktif yang belum punya kode sama sekali.
  dipilih.value = new Set(kelola.aktif.filter((b) => !b.kode?.length).map((b) => b.id))
  awalSelesai.value = true
})

const terlihat = computed(() => saringKelola(kelola.barang, kata.value, 'semua'))
const daftar = computed(() => terlihat.value.slice(0, TAMPIL_MAKS))
const terpilih = computed(() => kelola.barang.filter((b) => dipilih.value.has(b.id)))
const perluKode = computed(() => terpilih.value.filter((b) => !b.kode?.length))
const jumlahSalinan = computed(() => Math.max(1, Math.min(MAKS_SALINAN, Math.floor(Number(salinan.value)) || 1)))
const jumlahLabel = computed(() => terpilih.value.length * jumlahSalinan.value)
const lembarCetak = computed(() =>
  bagiLembar(
    susunLabel(
      terpilih.value.filter((b) => kodeCetak(b)).map((b) => ({ id: b.id, nama: b.nama, kode: kodeCetak(b), harga: b.harga_jual })),
      jumlahSalinan.value,
    ),
    t.value,
  ),
)
const contoh = computed(() => terpilih.value.find((b) => kodeCetak(b)) || null)

function ubah(id, ya) {
  const s = new Set(dipilih.value)
  if (ya) s.add(id)
  else s.delete(id)
  dipilih.value = s
}
const belumBerkode = () => (dipilih.value = new Set(kelola.aktif.filter((b) => !b.kode?.length).map((b) => b.id)))
const semuaTerlihat = () => (dipilih.value = new Set([...dipilih.value, ...terlihat.value.map((b) => b.id)]))
const kosongkan = () => (dipilih.value = new Set())

// Memastikan tiap barang terpilih punya kode (buatKode, maksimal 100 per permintaan), lalu membuka dialog cetak.
async function cetak() {
  if (sibuk.value || !terpilih.value.length) return
  galat.value = ''
  sibuk.value = true
  try {
    const butuh = perluKode.value.map((b) => b.id)
    if (butuh.length) {
      if (koneksi.luringSekarang()) {
        galat.value = 'Membuat kode baru butuh internet. Pilih barang yang sudah berkode, atau sambungkan internet.'
        return
      }
      for (let i = 0; i < butuh.length; i += 100) {
        const r = await auth.kirim('buatKode', { id_barang: butuh.slice(i, i + 100) })
        if (!r.ok) {
          galat.value = r.galat || 'Gagal membuat kode. Coba lagi.'
          return
        }
        r.data.barang.forEach((b) => kelola.terapkan(b))
      }
    }
    await nextTick()
    window.print()
  } finally {
    sibuk.value = false
  }
}
</script>

<template>
  <Kerangka>
    <div class="mx-auto max-w-3xl pb-6">
      <div class="flex items-center gap-2">
        <RouterLink to="/barang" class="flex h-12 w-12 shrink-0 items-center justify-center rounded-tombol bg-white shadow-kartu" aria-label="Kembali ke Barang">
          <PhArrowLeft :size="22" aria-hidden="true" />
        </RouterLink>
        <h1 class="font-judul text-xl font-bold">Cetak label kode</h1>
      </div>
      <p class="mt-2 text-sm text-muted">
        Label berkode batang (Code 128) untuk ditempel di barang tanpa barcode. Barang yang belum punya kode diberi kode buatan sendiri (ITG-…). Barang yang sudah punya kode dicetak dengan kodenya.
      </p>

      <section class="mt-4 rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-tata">
        <h2 id="judul-tata" class="font-judul text-lg font-bold">Tata letak</h2>
        <div class="mt-2 flex flex-col gap-2" role="radiogroup" aria-labelledby="judul-tata">
          <label v-for="l in Object.values(TATA_LETAK)" :key="l.id" class="flex min-h-12 items-center gap-3 rounded-tombol bg-paper px-3" :class="tataId === l.id ? 'ring-2 ring-blue' : ''">
            <input v-model="tataId" type="radio" name="tata" :value="l.id" class="h-5 w-5" />
            <span class="min-w-0"><span class="font-medium">{{ l.nama }}</span> <span class="text-sm text-muted">· {{ labelPerLembar(l) }} label per lembar</span></span>
          </label>
        </div>
        <div class="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
          <label class="flex min-h-11 items-center gap-2">
            <input v-model="denganHarga" type="checkbox" class="h-5 w-5" data-testid="label-harga" />
            <span>Tampilkan harga</span>
          </label>
          <label class="flex min-h-11 items-center gap-2">
            <span>Salinan per barang</span>
            <input v-model.number="salinan" type="number" min="1" :max="MAKS_SALINAN" inputmode="numeric" class="angka h-11 w-20 rounded-tombol border border-line bg-white px-2 text-center" data-testid="label-salinan" />
          </label>
        </div>
      </section>

      <section class="mt-4 rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-pilih">
        <h2 id="judul-pilih" class="font-judul text-lg font-bold">Barang</h2>
        <label class="relative mt-2 block">
          <span class="sr-only">Cari barang</span>
          <PhMagnifyingGlass :size="22" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input v-model="kata" type="search" placeholder="Cari barang" autocomplete="off" class="h-12 w-full rounded-tombol border border-line bg-white pr-3 pl-11 text-base" />
        </label>
        <div class="mt-2 flex flex-wrap gap-2 text-sm">
          <button type="button" class="min-h-11 rounded-full bg-paper px-4 font-medium" data-testid="label-belum" @click="belumBerkode">Yang belum berkode</button>
          <button type="button" class="min-h-11 rounded-full bg-paper px-4 font-medium" data-testid="label-semua" @click="semuaTerlihat">Pilih yang terlihat</button>
          <button type="button" class="min-h-11 rounded-full bg-paper px-4 font-medium" @click="kosongkan">Kosongkan</button>
        </div>
        <p v-if="!awalSelesai && kelola.memuat" class="mt-3 text-sm text-muted">Memuat daftar barang…</p>
        <p v-else-if="kelola.galat && !kelola.sudahMuat" class="mt-3 text-sm text-bad" role="alert">{{ kelola.galat }}</p>
        <p v-else-if="!daftar.length" class="mt-3 text-sm text-muted">Tidak ada barang yang cocok.</p>
        <ul v-else class="mt-3 flex max-h-96 flex-col gap-1 overflow-y-auto" aria-label="Pilih barang untuk dicetak">
          <li v-for="b in daftar" :key="b.id">
            <label class="flex min-h-12 items-center gap-3 rounded-tombol bg-paper px-3">
              <input type="checkbox" class="h-5 w-5 shrink-0" :checked="dipilih.has(b.id)" :data-uji="`label-${b.nama}`" @change="ubah(b.id, $event.target.checked)" />
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium" :class="b.aktif ? '' : 'text-muted'">{{ b.nama }}</span>
                <span class="angka block truncate text-sm text-muted">{{ kodeCetak(b) || 'belum ada kode' }}</span>
              </span>
            </label>
          </li>
        </ul>
        <p v-if="terlihat.length > TAMPIL_MAKS" class="mt-2 text-sm text-muted">Menampilkan {{ TAMPIL_MAKS }} dari {{ terlihat.length }} barang. Persempit dengan kolom cari.</p>
      </section>

      <section class="mt-4 rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-cetak">
        <h2 id="judul-cetak" class="font-judul text-lg font-bold">Cetak</h2>
        <p class="mt-1 angka text-sm" role="status" data-testid="label-ringkas">
          {{ terpilih.length }} barang · {{ jumlahLabel }} label · {{ jumlahLembar(jumlahLabel, t) }} lembar<template v-if="perluKode.length"> · {{ perluKode.length }} kode akan dibuat</template>
        </p>
        <div v-if="contoh" class="mt-3 overflow-x-auto">
          <div class="inline-block rounded-tombol border border-line">
            <LabelKode :nama="contoh.nama" :kode="kodeCetak(contoh)" :harga="denganHarga ? contoh.harga_jual : null" :t="t" />
          </div>
          <p class="mt-1 text-sm text-muted">Contoh label pertama.</p>
        </div>
        <p v-if="galat" class="mt-3 rounded-tombol border border-bad bg-white p-3 text-sm font-medium text-bad" role="alert">{{ galat }}</p>
        <Tombol class="mt-3 flex w-full items-center justify-center gap-2" :disabled="sibuk || !terpilih.length" data-testid="label-cetak" @click="cetak">
          <PhPrinter :size="22" aria-hidden="true" />{{ sibuk ? 'Menyiapkan…' : 'Cetak label' }}
        </Tombol>
        <p class="mt-2 text-sm text-muted">Di dialog cetak pilih ukuran kertas A4, skala 100 persen (jangan "muat ke halaman"), tanpa kepala dan kaki halaman. Bisa juga "Simpan sebagai PDF".</p>
      </section>
    </div>
    <PitaPesan :teks="pesan" />

    <!-- Hanya tampil saat mencetak: dipindah ke <body> supaya bisa menyembunyikan seluruh aplikasi. -->
    <Teleport to="body">
      <div v-if="lembarCetak.length" class="area-cetak" aria-hidden="true" data-testid="area-cetak">
        <section v-for="(lembar, i) in lembarCetak" :key="i" class="lembar-cetak">
          <div
            class="kisi-label"
            :style="{ left: `${t.kiri}mm`, top: `${t.atas}mm`, gridTemplateColumns: `repeat(${t.kolom}, ${t.lebar}mm)`, gridAutoRows: `${t.tinggi}mm` }"
          >
            <LabelKode v-for="(l, j) in lembar" :key="j" :nama="l.nama" :kode="l.kode" :harga="denganHarga ? l.harga : null" :t="t" />
          </div>
        </section>
      </div>
    </Teleport>
  </Kerangka>
</template>

<style>
.area-cetak { display: none; }
@media print {
  @page label { size: A4 portrait; margin: 0; }
  #app { display: none !important; }
  .area-cetak { display: block !important; }
  .lembar-cetak { page: label; position: relative; width: 210mm; height: 297mm; overflow: hidden; break-after: page; }
  .lembar-cetak:last-child { break-after: auto; }
  .kisi-label { position: absolute; display: grid; }
  body { background: #fff !important; }
}
</style>
