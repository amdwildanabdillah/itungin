<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { PhArrowLeft, PhCheckCircle, PhDownloadSimple, PhFileCsv, PhUploadSimple, PhWarningCircle } from '@phosphor-icons/vue'
import { useAuthStore } from '../stores/auth'
import { useKelolaStore } from '../stores/kelola'
import { useKoneksiStore } from '../stores/koneksi'
import { BATAS_BYTE, dekodeBerkas, unduhTeks } from '../lib/csv'
import { BATAS_BARIS_DEMO, JENIS, bacaTabel, barisKirim, csvBermasalah, kirimImpor, periksa, ringkasan, templatCsv } from '../lib/impor'
import Kerangka from '../components/Kerangka.vue'
import Tombol from '../components/Tombol.vue'

const auth = useAuthStore()
const kelola = useKelolaStore()
const koneksi = useKoneksiStore()
const router = useRouter()
const modeDemo = import.meta.env.VITE_MODE_DEMO === 'true'

const LANGKAH = ['Jenis', 'Berkas', 'Pratinjau', 'Simpan']
const langkah = ref(1)
const jenis = ref('barang')
const membaca = ref(false)
const galat = ref('')
const peringatan = ref([])
const namaBerkas = ref('')
const tabel = ref(null)
const hasil = ref([]) // pratinjau per baris
const filter = ref('semua')
const tampilMaks = ref(100)
const alasan = ref('')
const menyimpan = ref(false)
const kemajuan = ref({ selesai: 0, total: 0 })
const hasilKirim = ref(new Map())
const sisa = ref([])
const berhenti = ref('')
const lamaMs = ref(0)
const sudahMulai = ref(false)

const def = computed(() => JENIS[jenis.value])
const online = computed(() => koneksi.tersambung)
const alasanSah = computed(() => jenis.value !== 'stok' || (alasan.value.trim().length >= 3 && alasan.value.trim().length <= 100))

// Hasil akhir = pratinjau yang ditimpa jawaban server (server memeriksa ulang, jadi bisa berbeda).
const hasilAkhir = computed(() =>
  hasil.value.map((h) => {
    const s = hasilKirim.value.get(h.no)
    return s ? { ...h, status: s.status, alasan: s.alasan || '' } : h
  }),
)
const hitung = computed(() => ringkasan(sudahMulai.value ? hasilAkhir.value : hasil.value))
const dapatDisimpan = computed(() => barisKirim(hasil.value).length)
const belumTersimpan = computed(() => sisa.value.length)
const terfilter = computed(() => (filter.value === 'semua' ? hasil.value : hasil.value.filter((h) => h.status === filter.value)))
const tampil = computed(() => terfilter.value.slice(0, tampilMaks.value))

const LABEL = { baru: 'Baru', diperbarui: 'Diperbarui', sama: 'Sama', bermasalah: 'Bermasalah' }
const WARNA = { baru: 'bg-lime text-ink', diperbarui: 'bg-blue text-white', sama: 'bg-paper text-muted', bermasalah: 'bg-bad text-white' }
const lamaTeks = computed(() => {
  const d = Math.round(lamaMs.value / 1000)
  return d >= 60 ? `${Math.floor(d / 60)} mnt ${d % 60} dtk` : `${d} dtk`
})

function pilihJenis(j) {
  jenis.value = j
}
function unduhTemplat() {
  unduhTeks(`templat-impor-${jenis.value}.csv`, templatCsv(jenis.value))
}
function ulang() {
  langkah.value = 1
  tabel.value = null
  hasil.value = []
  galat.value = ''
  peringatan.value = []
  namaBerkas.value = ''
  filter.value = 'semua'
  tampilMaks.value = 100
  hasilKirim.value = new Map()
  sisa.value = []
  berhenti.value = ''
  sudahMulai.value = false
}

async function pilihBerkas(e) {
  const berkas = e.target.files?.[0]
  e.target.value = '' // boleh memilih berkas yang sama lagi setelah diperbaiki
  if (!berkas) return
  galat.value = ''
  if (berkas.size > BATAS_BYTE) {
    galat.value = 'Berkas lebih dari 1 MB. Pecah menjadi beberapa berkas.'
    return
  }
  membaca.value = true
  try {
    const { teks, peringatan: p } = dekodeBerkas(await berkas.arrayBuffer())
    const t = bacaTabel(teks, jenis.value)
    if (t.galat) {
      galat.value = t.galat
      return
    }
    if (modeDemo && t.baris.length > BATAS_BARIS_DEMO) {
      galat.value = `Di versi demo, satu berkas paling banyak ${BATAS_BARIS_DEMO} baris.`
      return
    }
    if (!online.value) {
      galat.value = 'Impor butuh koneksi untuk membandingkan dengan daftar barang terbaru. Sambungkan internet lalu coba lagi.'
      return
    }
    const ok = await kelola.muat() // pembanding harus yang terbaru
    if (!ok) {
      galat.value = kelola.galat || 'Daftar barang belum bisa dimuat. Coba lagi.'
      return
    }
    tabel.value = t
    peringatan.value = [...(p ? [p] : []), ...t.peringatan]
    namaBerkas.value = berkas.name
    hasil.value = periksa(jenis.value, t, kelola.barang)
    filter.value = 'semua'
    tampilMaks.value = 100
    langkah.value = 3
  } catch {
    galat.value = 'Berkas tidak bisa dibaca.'
  } finally {
    membaca.value = false
  }
}

async function simpan(baris = barisKirim(hasil.value)) {
  if (menyimpan.value || !baris.length || !alasanSah.value) return
  langkah.value = 4
  sudahMulai.value = true
  menyimpan.value = true
  berhenti.value = ''
  const mulai = performance.now()
  const total = Math.ceil(baris.length / 100)
  kemajuan.value = { selesai: 0, total }
  const r = await kirimImpor({
    jenis: jenis.value,
    berkas: namaBerkas.value,
    alasan: jenis.value === 'stok' ? alasan.value.trim() : '',
    baris,
    kirim: (d) => auth.kirim('impor', d),
    saatKemajuan: (k) => (kemajuan.value = k),
  })
  const peta = new Map(hasilKirim.value)
  for (const [no, h] of r.hasil) peta.set(no, h)
  hasilKirim.value = peta
  sisa.value = r.sisa
  berhenti.value = r.berhenti
  lamaMs.value += performance.now() - mulai
  menyimpan.value = false
  kelola.muat() // salinan daftar barang mengikuti server
}

function unduhBermasalah() {
  unduhTeks(`baris-bermasalah-${jenis.value}.csv`, csvBermasalah(tabel.value, hasilAkhir.value))
}
function selesai() {
  router.push('/barang')
}
</script>

<template>
  <Kerangka>
    <div class="mx-auto max-w-3xl pb-6">
      <div class="flex items-center gap-2">
        <RouterLink to="/barang" class="flex h-12 w-12 shrink-0 items-center justify-center rounded-tombol bg-white shadow-kartu" aria-label="Kembali ke Barang">
          <PhArrowLeft :size="22" aria-hidden="true" />
        </RouterLink>
        <h1 class="font-judul text-xl font-bold">Impor dari CSV</h1>
      </div>

      <ol class="mt-4 flex gap-2 text-sm" aria-label="Langkah impor">
        <li
          v-for="(l, i) in LANGKAH"
          :key="l"
          class="flex min-h-10 flex-1 items-center justify-center rounded-full px-2 text-center font-medium"
          :class="langkah === i + 1 ? 'bg-ink text-white' : langkah > i + 1 ? 'bg-lime text-ink' : 'bg-white text-muted shadow-kartu'"
          :aria-current="langkah === i + 1 ? 'step' : undefined"
        >
          {{ i + 1 }}. {{ l }}
        </li>
      </ol>

      <p v-if="!online" class="mt-3 rounded-kartu bg-white p-3 text-sm text-warn shadow-kartu" role="status">
        Tidak ada koneksi. Templat tetap bisa diunduh, tetapi memeriksa dan menyimpan butuh internet.
      </p>

      <!-- 1. Jenis -->
      <section v-if="langkah === 1" class="mt-4 rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="j-judul">
        <h2 id="j-judul" class="font-judul text-lg font-bold">Apa yang mau diimpor?</h2>
        <div class="mt-3 flex flex-col gap-2" role="radiogroup" aria-label="Jenis impor">
          <button
            v-for="(d, k) in JENIS"
            :key="k"
            type="button"
            role="radio"
            :aria-checked="jenis === k"
            class="min-h-14 rounded-tombol border p-3 text-left"
            :class="jenis === k ? 'border-blue bg-blue/10 ring-2 ring-blue' : 'border-line bg-white'"
            @click="pilihJenis(k)"
          >
            <span class="block font-bold">{{ d.label }}</span>
            <span class="block text-sm text-muted">{{ d.ringkas }}</span>
          </button>
        </div>

        <div class="mt-4 text-sm">
          <p class="font-medium">Kolom di berkas ({{ def.label }}):</p>
          <p class="mt-1 text-muted">
            <template v-for="(k, i) in def.kolom" :key="k"><span class="font-mono">{{ k }}</span><b v-if="def.wajib.includes(k)" title="wajib">*</b><template v-if="i < def.kolom.length - 1">, </template></template>
          </p>
          <ul class="mt-2 list-disc pl-5 text-muted">
            <li v-if="jenis === 'barang'">Barang yang sudah ada dikenali lewat <span class="font-mono">id</span>, lalu <span class="font-mono">kode</span>, lalu nama. Stok barang yang sudah ada tidak diubah (pakai impor Stok atau Barang masuk).</li>
            <li v-if="jenis === 'barang'">Kolom opsional yang dikosongkan berarti tidak diubah. Beberapa kode dipisah <span class="font-mono">|</span>.</li>
            <li v-if="jenis === 'stok'">Isi stok hasil hitung fisik. Alasan diisi sekali di langkah Pratinjau dan tercatat sebagai koreksi.</li>
            <li v-if="jenis === 'masuk'">Kosongkan <span class="font-mono">harga_modal</span> untuk memakai harga modal sekarang.</li>
            <li>Uang tanpa sen: 1.500 atau Rp1.500 boleh, 1500,50 ditolak. Paling banyak 2.000 baris dan 1 MB per berkas.</li>
          </ul>
          <div class="mt-3 overflow-x-auto rounded-tombol border border-line">
            <table class="w-full min-w-max text-left text-xs">
              <thead class="bg-paper"><tr><th v-for="k in def.kolom" :key="k" class="px-2 py-1 font-mono">{{ k }}</th></tr></thead>
              <tbody>
                <tr v-for="(r, i) in def.contoh" :key="i" class="border-t border-line"><td v-for="(v, j) in r" :key="j" class="px-2 py-1">{{ v }}</td></tr>
              </tbody>
            </table>
          </div>
          <p class="mt-1 text-xs text-muted">Contoh di atas hanya untuk dilihat; berkas templat berisi baris judul saja.</p>
        </div>

        <div class="mt-4 flex flex-wrap gap-2">
          <Tombol varian="kedua" class="flex items-center gap-2" @click="unduhTemplat"><PhDownloadSimple :size="20" aria-hidden="true" />Unduh templat</Tombol>
          <Tombol class="flex items-center gap-2" @click="langkah = 2">Lanjut: pilih berkas</Tombol>
        </div>
      </section>

      <!-- 2. Berkas -->
      <section v-else-if="langkah === 2" class="mt-4 rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="b-judul">
        <h2 id="b-judul" class="font-judul text-lg font-bold">Pilih berkas CSV ({{ def.label }})</h2>
        <p class="mt-1 text-sm text-muted">Dari Excel atau Google Sheets: Simpan sebagai CSV. Pemisah koma, titik koma, dan tab dikenali otomatis.</p>
        <label class="mt-4 flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-kartu border-2 border-dashed border-line p-4 text-center" :class="membaca ? 'opacity-60' : ''">
          <PhUploadSimple :size="28" aria-hidden="true" />
          <span class="font-medium">{{ membaca ? 'Membaca dan memeriksa…' : 'Ketuk untuk memilih berkas' }}</span>
          <input type="file" accept=".csv,.txt,text/csv,text/plain" class="sr-only" :disabled="membaca" data-uji="berkas" @change="pilihBerkas" />
        </label>
        <p v-if="galat" class="mt-3 flex items-start gap-2 text-bad" role="alert"><PhWarningCircle :size="20" class="mt-0.5 shrink-0" aria-hidden="true" />{{ galat }}</p>
        <div class="mt-4"><Tombol varian="kedua" @click="langkah = 1">Kembali</Tombol></div>
      </section>

      <!-- 3. Pratinjau -->
      <section v-else-if="langkah === 3" class="mt-4" aria-labelledby="p-judul">
        <div class="rounded-kartu bg-white p-4 shadow-kartu">
          <h2 id="p-judul" class="flex items-center gap-2 font-judul text-lg font-bold"><PhFileCsv :size="22" aria-hidden="true" /><span class="min-w-0 truncate">{{ namaBerkas }}</span></h2>
          <p class="text-sm text-muted">{{ hasil.length }} baris diperiksa terhadap daftar barang terbaru. Belum ada yang disimpan.</p>
          <p v-for="p in peringatan" :key="p" class="mt-2 text-sm text-warn" role="status">{{ p }}</p>

          <div class="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter baris">
            <button
              type="button"
              class="min-h-11 rounded-full px-4 text-sm font-medium"
              :class="filter === 'semua' ? 'bg-ink text-white' : 'bg-paper text-ink'"
              :aria-pressed="filter === 'semua'"
              @click="filter = 'semua'; tampilMaks = 100"
            >Semua {{ hasil.length }}</button>
            <button
              v-for="(label, s) in LABEL"
              :key="s"
              type="button"
              class="min-h-11 rounded-full px-4 text-sm font-medium"
              :class="filter === s ? 'bg-ink text-white' : 'bg-paper text-ink'"
              :aria-pressed="filter === s"
              :data-status="s"
              @click="filter = s; tampilMaks = 100"
            >{{ label }} {{ hitung[s] }}</button>
          </div>

          <label v-if="jenis === 'stok'" class="mt-4 block">
            <span class="text-sm font-medium">Alasan koreksi (wajib, sekali untuk semua baris)</span>
            <input v-model="alasan" type="text" maxlength="100" placeholder="Contoh: Hitung fisik akhir bulan" class="mt-1 h-12 w-full rounded-tombol border border-line bg-white px-3 text-base" data-uji="alasan" />
            <span v-if="!alasanSah" class="text-sm text-muted">3 sampai 100 huruf.</span>
          </label>
        </div>

        <p v-if="!terfilter.length" class="mt-3 rounded-kartu bg-white p-4 text-center text-muted shadow-kartu">Tidak ada baris untuk filter ini.</p>
        <ul v-else class="mt-3 flex flex-col gap-2">
          <li v-for="h in tampil" :key="h.no" class="rounded-kartu bg-white p-3 shadow-kartu">
            <div class="flex items-start gap-2">
              <span class="shrink-0 rounded-full px-2 py-0.5 text-xs font-bold" :class="WARNA[h.status]">{{ LABEL[h.status] }}</span>
              <span class="min-w-0 flex-1 truncate font-medium">{{ h.nama || '(tanpa nama)' }}</span>
              <span class="shrink-0 text-xs text-muted">baris {{ h.no }}</span>
            </div>
            <p v-if="h.alasan" class="mt-1 text-sm text-bad">{{ h.alasan }}</p>
            <p v-if="h.perubahan.length" class="mt-1 text-sm text-muted">Berubah: {{ h.perubahan.join(', ') }}</p>
            <p v-if="h.catatan" class="mt-1 text-sm text-muted">{{ h.catatan }}</p>
          </li>
        </ul>
        <button v-if="terfilter.length > tampilMaks" type="button" class="mt-2 min-h-12 w-full rounded-tombol bg-white font-medium shadow-kartu" @click="tampilMaks += 200">
          Tampilkan lebih banyak ({{ terfilter.length - tampilMaks }} lagi)
        </button>

        <div class="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] mt-4 flex flex-wrap items-center gap-2 rounded-kartu bg-white p-3 shadow-kartu lg:bottom-4">
          <Tombol varian="kedua" @click="langkah = 2">Ganti berkas</Tombol>
          <Tombol v-if="hitung.bermasalah" varian="kedua" class="flex items-center gap-2" data-uji="unduh-bermasalah" @click="unduhBermasalah"><PhDownloadSimple :size="20" aria-hidden="true" />Baris bermasalah</Tombol>
          <Tombol class="ml-auto" :disabled="!dapatDisimpan || !online || !alasanSah" data-uji="simpan" @click="simpan()">
            {{ dapatDisimpan ? `Simpan ${dapatDisimpan} baris` : 'Tidak ada yang disimpan' }}
          </Tombol>
          <p v-if="!online" class="w-full text-sm text-warn">Butuh koneksi untuk menyimpan.</p>
          <p v-else-if="hitung.bermasalah && dapatDisimpan" class="w-full text-sm text-muted">Baris bermasalah dilewati. Perbaiki di berkas lalu impor lagi.</p>
        </div>
      </section>

      <!-- 4. Simpan -->
      <section v-else class="mt-4 rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="s-judul" aria-live="polite">
        <h2 id="s-judul" class="font-judul text-lg font-bold">
          {{ menyimpan ? 'Menyimpan…' : belumTersimpan ? 'Belum selesai' : 'Selesai' }}
        </h2>
        <div v-if="menyimpan" class="mt-3">
          <div class="h-3 overflow-hidden rounded-full bg-paper" role="progressbar" :aria-valuenow="kemajuan.selesai" :aria-valuemin="0" :aria-valuemax="kemajuan.total">
            <div class="h-full bg-blue transition-[width]" :style="{ width: (kemajuan.total ? (kemajuan.selesai / kemajuan.total) * 100 : 0) + '%' }"></div>
          </div>
          <p class="mt-2 text-sm text-muted">Bagian {{ Math.min(kemajuan.selesai + 1, kemajuan.total) }} dari {{ kemajuan.total }}. Jangan tutup layar ini; kalau tertutup, impor ulang berkasnya (yang sudah tersimpan tidak digandakan).</p>
        </div>
        <template v-else>
          <p v-if="berhenti" class="mt-2 flex items-start gap-2 text-bad" role="alert"><PhWarningCircle :size="20" class="mt-0.5 shrink-0" aria-hidden="true" />{{ berhenti }}</p>
          <p v-if="belumTersimpan" class="mt-2 font-medium">{{ belumTersimpan }} baris belum tersimpan.</p>
          <p v-else class="mt-2 flex items-center gap-2 font-medium"><PhCheckCircle :size="22" class="text-blue" aria-hidden="true" />Semua baris yang sah sudah diproses ({{ lamaTeks }}).</p>
          <dl class="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <div v-for="(label, s) in LABEL" :key="s" class="rounded-tombol bg-paper p-3">
              <dt class="text-muted">{{ label }}</dt>
              <dd class="angka text-xl font-bold" :data-hasil="s">{{ hitung[s] }}</dd>
            </div>
          </dl>
          <div class="mt-4 flex flex-wrap gap-2">
            <Tombol v-if="belumTersimpan" :disabled="!online" data-uji="lanjut" @click="simpan(sisa)">Coba lagi {{ belumTersimpan }} baris</Tombol>
            <Tombol v-if="hitung.bermasalah" varian="kedua" class="flex items-center gap-2" @click="unduhBermasalah"><PhDownloadSimple :size="20" aria-hidden="true" />Baris bermasalah</Tombol>
            <Tombol varian="kedua" @click="ulang">Impor berkas lain</Tombol>
            <Tombol @click="selesai">Selesai</Tombol>
          </div>
        </template>
      </section>
    </div>
  </Kerangka>
</template>
