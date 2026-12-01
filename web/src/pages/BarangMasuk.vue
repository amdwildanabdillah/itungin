<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { PhCamera, PhMagnifyingGlass, PhTrash, PhWarning } from '@phosphor-icons/vue'
import { useAuthStore } from '../stores/auth'
import { useKelolaStore } from '../stores/kelola'
import { pratinjauStok } from '../lib/barangForm'
import { saring } from '../lib/barang'
import { cocokKode } from '../lib/kode'
import { barisMasukBaru, isiBarisMasuk, labelRiwayat, periksaBarisMasuk, teksStokBerubah } from '../lib/stok'
import { formatRupiah } from '../lib/uang'
import { tanggalJamDari } from '../lib/tanggal'
import { usePesan } from '../lib/pesan'
import Kerangka from '../components/Kerangka.vue'
import KolomForm from '../components/KolomForm.vue'
import PitaPesan from '../components/PitaPesan.vue'
import Tombol from '../components/Tombol.vue'
import PemindaiKode from '../components/PemindaiKode.vue'

const auth = useAuthStore()
const kelola = useKelolaStore()
const { pesan, tampil } = usePesan()
const router = useRouter()
const pemindai = ref(false)

const kata = ref('')
const baris = ref([]) // barang yang dipilih: satu baris per barang, tiap baris punya id sendiri (kirim ulang aman)
const sibuk = ref(false)
const riwayat = ref([])
const riwayatGalat = ref('')

onMounted(() => {
  kelola.muat()
  muatRiwayat()
})

async function muatRiwayat() {
  const r = await auth.kirim('riwayatBarangMasuk')
  if (r.ok) {
    riwayat.value = r.data.entri
    riwayatGalat.value = ''
  } else riwayatGalat.value = r.galat
}

// Daftar yang bisa dicari: barang aktif yang belum dipilih.
const dipilihId = computed(() => new Set(baris.value.map((b) => b.id_barang)))
const saran = computed(() => saring(kelola.aktif, kata.value, '').filter((b) => !dipilihId.value.has(b.id)).slice(0, 30))

function tambah(b) {
  baris.value.push(barisMasukBaru(b))
}
// Scanner fisik: kode yang cocok persis lalu Enter langsung menambah barangnya ke daftar.
function enterCari() {
  const t = kata.value.trim()
  if (!t) return
  const b = cocokKode(kelola.aktif, t)
  if (!b) return tampil('Kode ini belum terdaftar di barang mana pun.')
  if (dipilihId.value.has(b.id)) tampil(`${b.nama} sudah ada di daftar.`)
  else tambah(b)
  kata.value = ''
}
// Pemindai kamera: kode dikenal menambah baris (jumlah 1), atau +1 jumlah bila barangnya sudah ada di daftar.
function dikenalKamera(b) {
  if (!b.aktif) return tampil(`${b.nama} nonaktif. Aktifkan dulu di menu Barang.`)
  const ada = baris.value.find((x) => x.id_barang === b.id)
  if (ada) {
    ada.jumlah = String((parseInt(ada.jumlah, 10) || 0) + 1)
    tampil(`${b.nama}: jumlah ${ada.jumlah}`)
  } else {
    const x = barisMasukBaru(b)
    x.jumlah = '1'
    baris.value.push(x)
    tampil(`${b.nama} ditambahkan.`)
  }
}
function terkaitKamera(b, kode) {
  kelola.terapkan(b)
  tampil(`Kode ${kode} dikaitkan ke ${b.nama}.`)
  if (b.aktif && !baris.value.some((x) => x.id_barang === b.id)) dikenalKamera(b)
}
function barangBaru(kode) {
  pemindai.value = false
  router.push({ path: '/barang', query: { kode } })
}
function buang(i) {
  baris.value.splice(i, 1)
}

async function simpanSemua() {
  if (sibuk.value || !baris.value.length) return
  if (!periksaBarisMasuk(baris.value)) return
  sibuk.value = true
  let berhasil = 0
  const sisa = []
  for (const b of baris.value) {
    b.galatServer = ''
    const r = await auth.kirim('barangMasuk', isiBarisMasuk(b))
    if (r.ok) {
      kelola.terapkanMasuk(b.id_barang, r.data.stok, r.data.harga_modal)
      berhasil++
    } else {
      b.galatServer = r.galat || 'Gagal menyimpan. Coba lagi.'
      sisa.push(b) // tetap di daftar dengan id yang sama
    }
  }
  baris.value = sisa
  sibuk.value = false
  if (berhasil) tampil(`${berhasil} barang disimpan.${sisa.length ? ` ${sisa.length} gagal, coba lagi.` : ''}`)
  if (!sisa.length) kata.value = ''
  muatRiwayat()
}
</script>

<template>
  <Kerangka>
    <div class="grid gap-6 pb-4 lg:grid-cols-[480px_minmax(0,1fr)]">
      <section class="min-w-0 rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-masuk">
        <h1 id="judul-masuk" class="font-judul text-xl font-bold">Barang masuk</h1>
        <p class="mt-1 text-sm text-muted">Pilih barang yang baru datang, isi jumlahnya. Boleh banyak barang sekaligus. Harga modal ikut harga terbaru.</p>

        <div class="mt-4">
          <span class="text-sm font-medium">Cari dan pilih barang</span>
          <div class="mt-1 flex gap-2">
            <label class="relative block min-w-0 flex-1">
              <span class="sr-only">Cari nama atau pindai kode</span>
              <PhMagnifyingGlass :size="22" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input v-model="kata" type="search" placeholder="Cari nama atau pindai kode" autocomplete="off" @keydown.enter.prevent="enterCari" class="h-12 w-full rounded-tombol border border-line bg-white pr-3 pl-11 text-base" />
            </label>
            <button type="button" class="flex h-12 w-12 shrink-0 items-center justify-center rounded-tombol bg-white shadow-kartu" aria-label="Pindai kode dengan kamera" data-testid="buka-pindai" @click="pemindai = true">
              <PhCamera :size="22" aria-hidden="true" />
            </button>
          </div>
          <p v-if="kelola.memuat && !kelola.sudahMuat" class="mt-2 text-sm text-muted">Memuat daftar barang…</p>
          <p v-else-if="kelola.galat && !kelola.sudahMuat" class="mt-2 text-sm text-bad" role="alert">{{ kelola.galat }}</p>
          <p v-else-if="!saran.length" class="mt-2 text-sm text-muted">{{ kata ? 'Tidak ada barang yang cocok.' : 'Semua barang aktif sudah dipilih.' }}</p>
          <ul v-else class="mt-2 flex max-h-56 flex-col gap-1 overflow-y-auto" aria-label="Daftar barang">
            <li v-for="b in saran" :key="b.id">
              <button type="button" class="flex min-h-12 w-full items-center justify-between gap-3 rounded-tombol bg-paper px-3 text-left" @click="tambah(b)">
                <span class="min-w-0 truncate font-medium">{{ b.nama }}</span>
                <span class="angka shrink-0 text-sm text-muted">stok {{ b.stok }}</span>
              </button>
            </li>
          </ul>
        </div>

        <form v-if="baris.length" class="mt-4 flex flex-col gap-3" novalidate @submit.prevent="simpanSemua">
          <h2 class="font-judul text-lg font-bold">Yang masuk ({{ baris.length }})</h2>
          <fieldset v-for="(b, i) in baris" :key="b.id" class="flex flex-col gap-3 rounded-kartu bg-paper p-3" :disabled="sibuk">
            <legend class="sr-only">{{ b.nama }}</legend>
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="truncate font-medium">{{ b.nama }}</p>
                <p class="angka text-sm text-muted">Stok sekarang {{ b.stok }} {{ b.satuan }}</p>
              </div>
              <button type="button" class="flex h-11 w-11 shrink-0 items-center justify-center rounded-tombol bg-white text-bad shadow-kartu" :aria-label="`Buang ${b.nama} dari daftar`" @click="buang(i)">
                <PhTrash :size="20" aria-hidden="true" />
              </button>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <KolomForm v-model="b.jumlah" label="Jumlah masuk" angka :maxlength="7" :galat="b.galat.jumlah" />
              <KolomForm v-model="b.modal" label="Modal per satuan" uang :galat="b.galat.harga_modal" />
            </div>
            <p v-if="pratinjauStok(b.stok, b.jumlah) !== null" class="angka text-sm font-bold" role="status">Stok jadi {{ pratinjauStok(b.stok, b.jumlah) }}</p>
            <p v-if="b.galatServer" class="flex items-start gap-2 text-sm font-medium text-bad" role="alert"><PhWarning :size="18" class="mt-0.5 shrink-0" aria-hidden="true" />{{ b.galatServer }}</p>
          </fieldset>
          <Tombol type="submit" :disabled="sibuk">{{ sibuk ? 'Menyimpan…' : baris.some((x) => x.galatServer) ? 'Coba lagi' : baris.length > 1 ? `Simpan semua (${baris.length})` : 'Simpan' }}</Tombol>
        </form>
      </section>

      <section class="min-w-0" aria-labelledby="judul-riwayat">
        <h2 id="judul-riwayat" class="font-judul text-lg font-bold">Riwayat stok</h2>
        <p v-if="riwayatGalat" class="mt-2 text-sm text-bad" role="alert">{{ riwayatGalat }}</p>
        <p v-else-if="!riwayat.length" class="mt-2 rounded-kartu bg-white p-6 text-center text-muted shadow-kartu">Belum ada perubahan stok.</p>
        <ul v-else class="mt-2 flex flex-col gap-2">
          <li v-for="e in riwayat" :key="e.id" class="flex items-center justify-between gap-3 rounded-kartu bg-white p-4 shadow-kartu">
            <div class="min-w-0">
              <p class="truncate font-medium">{{ e.nama_barang }} <span class="text-sm font-normal text-muted">· {{ labelRiwayat(e).judul }}</span></p>
              <p class="text-sm text-muted">{{ tanggalJamDari(e.waktu) }}<template v-if="e.jenis !== 'koreksi' && e.jenis !== 'awal'"> · modal {{ formatRupiah(e.harga_modal) }}</template><template v-if="teksStokBerubah(e)"> · {{ teksStokBerubah(e) }}</template></p>
              <p v-if="labelRiwayat(e).detail" class="break-words text-sm">{{ labelRiwayat(e).detail }}</p>
            </div>
            <p class="angka shrink-0 font-bold" :class="e.jumlah < 0 ? 'text-warn' : ''">{{ labelRiwayat(e).jumlah }}</p>
          </li>
        </ul>
      </section>
    </div>
    <PemindaiKode :buka="pemindai" :barang="kelola.barang" @tutup="pemindai = false" @dikenal="dikenalKamera" @terkait="terkaitKamera" @baru="barangBaru" @info="tampil" />
    <PitaPesan :teks="pesan" />
  </Kerangka>
</template>
