<script setup>
import { computed, onMounted, ref } from 'vue'
import { PhArrowClockwise, PhCheckCircle, PhXCircle } from '@phosphor-icons/vue'
import { useAntreanStore } from '../stores/antrean'
import { useAuthStore } from '../stores/auth'
import { useProdukStore } from '../stores/produk'
import { useKelolaStore } from '../stores/kelola'
import { ringkasRiwayat } from '../lib/riwayat'
import { formatRupiah } from '../lib/uang'
import { geserHari, hariIni, jamDari, labelTanggal, tanggalValid } from '../lib/tanggal'
import { useMedia } from '../lib/media'
import { usePesan } from '../lib/pesan'
import Kerangka from '../components/Kerangka.vue'
import RincianTransaksi from '../components/RincianTransaksi.vue'
import LembarBawah from '../components/LembarBawah.vue'
import Konfirmasi from '../components/Konfirmasi.vue'
import PitaPesan from '../components/PitaPesan.vue'
import Tombol from '../components/Tombol.vue'

const auth = useAuthStore()
const antrean = useAntreanStore()
const produk = useProdukStore()
const kelola = useKelolaStore()
const desktop = useMedia('(min-width: 1024px)')
const { pesan, tampil } = usePesan()

const mode = ref('hari') // hari | kemarin | pilih  (kasir hanya 'hari')
const tanggalPilih = ref(hariIni())
const daftar = ref([])
const tanggalMuat = ref(hariIni())
const memuat = ref(false)
const galat = ref('')
const dipilihId = ref('')
const tanyaBatal = ref(false)
const catatan = ref('')
const sibukBatal = ref(false)
const galatBatal = ref('')
let urutan = 0

const tanggal = computed(() => {
  if (mode.value === 'kemarin') return geserHari(hariIni(), -1)
  if (mode.value === 'pilih' && tanggalValid(tanggalPilih.value)) return tanggalPilih.value
  return hariIni()
})
// Filter kasir dan metode (pemilik) bekerja pada daftar yang sudah dimuat untuk tanggal itu.
const filterKasir = ref('')
const filterMetode = ref('')
const namaKasir = computed(() => [...new Set(daftar.value.map((t) => t.kasir))].sort((a, b) => a.localeCompare(b, 'id')))
const tampilDaftar = computed(() =>
  daftar.value.filter((t) => (!filterKasir.value || t.kasir === filterKasir.value) && (!filterMetode.value || t.metode === filterMetode.value)),
)
const ringkas = computed(() => ringkasRiwayat(tampilDaftar.value))
const dipilih = computed(() => daftar.value.find((t) => t.id === dipilihId.value))

async function muat() {
  const saya = ++urutan // abaikan jawaban lama bila filter berganti cepat
  memuat.value = true
  galat.value = ''
  const r = await auth.kirim('daftarTransaksi', auth.pemilik ? { tanggal: tanggal.value } : {})
  if (saya !== urutan) return
  memuat.value = false
  if (r.ok) {
    daftar.value = r.data.transaksi
    tanggalMuat.value = r.data.tanggal
    if (!dipilih.value) dipilihId.value = ''
  } else {
    galat.value = r.galat || 'Gagal memuat riwayat.'
  }
}
onMounted(muat)

function ubahMode(m) {
  mode.value = m
  dipilihId.value = ''
  muat()
}
function ubahTanggal() {
  if (tanggalValid(tanggalPilih.value)) {
    mode.value = 'pilih'
    dipilihId.value = ''
    muat()
  }
}

function bukaBatal() {
  catatan.value = ''
  galatBatal.value = ''
  tanyaBatal.value = true
}
async function batalkan() {
  const t = dipilih.value
  if (!t || sibukBatal.value) return
  sibukBatal.value = true
  galatBatal.value = ''
  const r = await auth.kirim('batalkanTransaksi', { id: t.id, catatan: catatan.value.trim() })
  sibukBatal.value = false
  if (!r.ok) {
    galatBatal.value = r.galat || 'Gagal membatalkan. Coba lagi.'
    return
  }
  t.status = 'batal'
  t.catatan_batal = r.data.transaksi.catatan_batal
  tanyaBatal.value = false
  produk.terapkanStok(r.data.stok)
  if (kelola.sudahMuat) kelola.terapkanStok(r.data.stok)
  tampil(`${t.nomor} dibatalkan. Stok dikembalikan.`)
}
</script>

<template>
  <Kerangka>
    <p
      v-if="antrean.ringkas.tertunda && tanggal === hariIni()"
      class="mb-3 rounded-tombol border border-line bg-white p-3 text-sm shadow-kartu"
      role="status"
    >
      {{ antrean.ringkas.tertunda }} penjualanmu hari ini masih menunggu dikirim dan belum muncul di daftar ini.
    </p>
    <div class="grid gap-6 pb-4 lg:grid-cols-[minmax(0,1fr)_400px]">
      <section class="min-w-0">
        <div class="flex items-center gap-2">
          <h1 class="font-judul text-xl font-bold">Riwayat</h1>
          <button
            type="button"
            class="ml-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-tombol bg-white shadow-kartu disabled:opacity-50"
            aria-label="Perbarui riwayat"
            :disabled="memuat"
            @click="muat"
          >
            <PhArrowClockwise :size="22" :class="memuat ? 'motion-safe:animate-spin' : ''" aria-hidden="true" />
          </button>
        </div>

        <div v-if="auth.pemilik" class="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Tanggal">
          <button
            v-for="m in [['hari', 'Hari ini'], ['kemarin', 'Kemarin']]"
            :key="m[0]"
            type="button"
            class="min-h-11 rounded-full px-4 text-sm font-medium"
            :class="mode === m[0] ? 'bg-ink text-white' : 'bg-white text-ink shadow-kartu'"
            :aria-pressed="mode === m[0]"
            @click="ubahMode(m[0])"
          >
            {{ m[1] }}
          </button>
          <label class="flex items-center gap-2">
            <span class="sr-only">Pilih tanggal</span>
            <input
              v-model="tanggalPilih"
              type="date"
              :max="hariIni()"
              class="min-h-11 rounded-full border px-3 text-sm"
              :class="mode === 'pilih' ? 'border-ink bg-ink text-white' : 'border-line bg-white'"
              @change="ubahTanggal"
            />
          </label>
        </div>
        <div v-if="auth.pemilik && daftar.length" class="mt-3 flex flex-wrap gap-2">
          <label class="min-w-0 flex-1">
            <span class="sr-only">Saring kasir</span>
            <select v-model="filterKasir" class="h-11 w-full rounded-tombol border border-line bg-white px-3 text-sm">
              <option value="">Semua kasir</option>
              <option v-for="n in namaKasir" :key="n" :value="n">{{ n }}</option>
            </select>
          </label>
          <label class="min-w-0 flex-1">
            <span class="sr-only">Saring metode bayar</span>
            <select v-model="filterMetode" class="h-11 w-full rounded-tombol border border-line bg-white px-3 text-sm">
              <option value="">Semua metode</option>
              <option value="tunai">Tunai</option>
              <option value="qris">QRIS</option>
            </select>
          </label>
        </div>
        <p class="mt-3 text-sm text-muted">{{ labelTanggal(tanggalMuat) }}</p>

        <div class="mt-3 rounded-kartu bg-white p-4 shadow-kartu" role="status">
          <p class="angka"><span class="font-bold">{{ ringkas.selesai }}</span> transaksi · <span class="font-judul text-xl font-bold">{{ formatRupiah(ringkas.total) }}</span></p>
          <p v-if="ringkas.batal" class="text-sm text-muted">{{ ringkas.batal }} dibatalkan (tidak dihitung)</p>
        </div>

        <div v-if="memuat && !daftar.length" class="mt-4 flex flex-col gap-2" aria-busy="true">
          <div v-for="i in 5" :key="i" class="h-[68px] rounded-kartu bg-line/60 motion-safe:animate-pulse"></div>
        </div>
        <div v-else-if="galat" class="mt-4 rounded-kartu bg-white p-6 text-center shadow-kartu" role="alert">
          <p class="font-medium text-bad">{{ galat }}</p>
          <Tombol class="mt-3" @click="muat">Coba lagi</Tombol>
        </div>
        <p v-else-if="!daftar.length" class="mt-4 rounded-kartu bg-white p-6 text-center text-muted shadow-kartu">Belum ada transaksi.</p>
        <p v-else-if="!tampilDaftar.length" class="mt-4 rounded-kartu bg-white p-6 text-center text-muted shadow-kartu">Tidak ada transaksi untuk saringan ini.</p>
        <ul v-else class="mt-4 flex flex-col gap-2">
          <li v-for="t in tampilDaftar" :key="t.id">
            <button
              type="button"
              class="flex w-full items-center justify-between gap-3 rounded-kartu bg-white p-4 text-left shadow-kartu"
              :class="dipilihId === t.id ? 'ring-2 ring-blue' : ''"
              @click="dipilihId = t.id"
            >
              <span class="min-w-0">
                <span class="block truncate font-medium" :class="t.status === 'batal' ? 'line-through text-muted' : ''">{{ t.nomor }}</span>
                <span class="flex items-center gap-1 text-sm" :class="t.status === 'batal' ? 'font-bold text-bad' : 'text-muted'">
                  <PhXCircle v-if="t.status === 'batal'" :size="16" aria-hidden="true" />
                  <PhCheckCircle v-else :size="16" aria-hidden="true" />
                  {{ jamDari(t.waktu) }} · {{ t.status === 'batal' ? 'Batal' : 'Selesai' }} · {{ t.metode === 'qris' ? 'QRIS' : 'Tunai' }}<template v-if="auth.pemilik"> · {{ t.kasir }}</template>
                </span>
              </span>
              <span class="angka shrink-0 font-bold" :class="t.status === 'batal' ? 'line-through text-muted' : ''">{{ formatRupiah(t.total) }}</span>
            </button>
          </li>
        </ul>
      </section>

      <aside v-if="desktop" class="sticky top-20 max-h-[calc(100dvh-6.5rem)] self-start overflow-y-auto rounded-kartu bg-paper p-4 ring-1 ring-line" aria-label="Rincian transaksi">
        <RincianTransaksi v-if="dipilih" :transaksi="dipilih" :bisa-batal="auth.pemilik" @batalkan="bukaBatal" />
        <p v-else class="py-8 text-center text-muted">Pilih transaksi untuk melihat rinciannya.</p>
      </aside>
    </div>

    <LembarBawah v-if="!desktop" :buka="!!dipilih" judul="Rincian transaksi" @tutup="dipilihId = ''">
      <RincianTransaksi v-if="dipilih" :transaksi="dipilih" :bisa-batal="auth.pemilik" @batalkan="bukaBatal" />
    </LembarBawah>

    <Konfirmasi
      :buka="tanyaBatal"
      judul="Batalkan transaksi?"
      :pesan="dipilih ? `${dipilih.nomor} senilai ${formatRupiah(dipilih.total)} akan ditandai batal. Stok barang di dalamnya akan dikembalikan. Transaksi tidak dihapus.` : ''"
      label-ya="Batalkan transaksi"
      bahaya
      :sibuk="sibukBatal"
      @ya="batalkan"
      @batal="tanyaBatal = false"
    >
      <div>
        <label for="catatan-batal" class="text-sm font-medium">Catatan (boleh dikosongkan)</label>
        <input id="catatan-batal" v-model="catatan" maxlength="200" autocomplete="off" class="mt-1 h-12 w-full rounded-tombol border border-line bg-white px-3 text-base" />
        <p v-if="galatBatal" class="mt-2 text-sm text-bad" role="alert">{{ galatBatal }}</p>
      </div>
    </Konfirmasi>

    <PitaPesan :teks="pesan" />
  </Kerangka>
</template>
