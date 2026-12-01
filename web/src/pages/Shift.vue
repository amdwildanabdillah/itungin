<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { PhArrowClockwise, PhCheckCircle, PhClockCountdown, PhWarning } from '@phosphor-icons/vue'
import { useAuthStore } from '../stores/auth'
import { useShiftStore } from '../stores/shift'
import { formatRupiah } from '../lib/uang'
import { hapusDigitUang, nilaiUang, tambahDigitBoleh0 } from '../lib/hitung'
import { labelBuka, teksKoreksi, teksSelisih } from '../lib/shift'
import { hariIni, jamDari, tanggalValid } from '../lib/tanggal'
import { usePesan } from '../lib/pesan'
import Kerangka from '../components/Kerangka.vue'
import LembarBawah from '../components/LembarBawah.vue'
import PapanAngka from '../components/PapanAngka.vue'
import PitaPesan from '../components/PitaPesan.vue'
import TutupShift from '../components/TutupShift.vue'
import Tombol from '../components/Tombol.vue'

const auth = useAuthStore()
const shift = useShiftStore()
const router = useRouter()
const { pesan, tampil } = usePesan()

const rinci = ref(null) // shift terbuka milikku, lengkap dengan angka berjalan
const memuat = ref(true)
const galatMuat = ref('')

// Buka shift
const idBuka = crypto.randomUUID() // dipakai ulang saat "Coba lagi": kirim ganda tidak membuka dua shift
const teksModal = ref('')
const sibukBuka = ref(false)
const galatBuka = ref('')
const modal = computed(() => nilaiUang(teksModal.value))

// Tutup shift (sendiri atau tutup paksa oleh pemilik)
const yangDitutup = ref(null) // { shift, paksa }

// Daftar shift (pemilik)
const tanggal = ref(hariIni())
const daftar = ref([])
const memuatDaftar = ref(false)
const galatDaftar = ref('')

async function muatSaya() {
  memuat.value = true
  galatMuat.value = ''
  const r = await auth.kirim('shiftSaya', { rinci: true })
  memuat.value = false
  if (!r.ok) {
    galatMuat.value = r.galat || 'Shift belum bisa dimuat.'
    return
  }
  rinci.value = r.data.shift
  shift.atur(r.data.shift)
}

async function muatDaftar() {
  if (!auth.pemilik) return
  memuatDaftar.value = true
  galatDaftar.value = ''
  const r = await auth.kirim('daftarShift', { tanggal: tanggal.value })
  memuatDaftar.value = false
  if (r.ok) daftar.value = r.data.shift
  else galatDaftar.value = r.galat || 'Daftar shift belum bisa dimuat.'
}

onMounted(() => {
  muatSaya()
  muatDaftar()
})

function ubahTanggal() {
  if (tanggalValid(tanggal.value)) muatDaftar()
}

async function buka() {
  if (sibukBuka.value) return
  sibukBuka.value = true
  galatBuka.value = ''
  const r = await auth.kirim('bukaShift', { id: idBuka, modal_awal: modal.value })
  sibukBuka.value = false
  if (r.ok || r.data?.shift) {
    // Sudah terbuka di perangkat lain juga dianggap berhasil: pakai shift yang ada.
    shift.atur(r.data.shift)
    router.replace('/')
    return
  }
  galatBuka.value = r.galat || 'Gagal membuka shift. Coba lagi.'
}

function mintaTutupSendiri() {
  yangDitutup.value = { shift: rinci.value, paksa: false }
}
function mintaTutupPaksa(s) {
  yangDitutup.value = { shift: { ...s }, paksa: auth.id !== s.id_kasir }
}
async function selesaiTutup() {
  yangDitutup.value = null
  await Promise.all([muatSaya(), muatDaftar()])
  tampil('Shift ditutup.')
}

const milikku = computed(() => daftar.value.filter((s) => s.id_kasir === auth.id))
</script>

<template>
  <Kerangka>
    <div class="mx-auto flex max-w-[640px] flex-col gap-4 pb-4">
      <div class="flex items-center gap-2">
        <h1 class="font-judul text-xl font-bold">Shift</h1>
        <button
          type="button"
          class="ml-auto flex h-12 w-12 items-center justify-center rounded-tombol bg-white shadow-kartu disabled:opacity-50"
          aria-label="Perbarui"
          :disabled="memuat || memuatDaftar"
          @click="muatSaya(); muatDaftar()"
        >
          <PhArrowClockwise :size="22" :class="memuat || memuatDaftar ? 'motion-safe:animate-spin' : ''" aria-hidden="true" />
        </button>
      </div>

      <div v-if="memuat && !rinci" class="h-40 rounded-kartu bg-line/60 motion-safe:animate-pulse" aria-busy="true"></div>
      <div v-else-if="galatMuat" class="rounded-kartu bg-white p-6 text-center shadow-kartu" role="alert">
        <p class="font-medium text-bad">{{ galatMuat }}</p>
        <Tombol class="mt-3" @click="muatSaya">Coba lagi</Tombol>
      </div>

      <!-- Tidak ada shift terbuka: modal awal. Layar ini hanya muncul bila memang belum ada shift. -->
      <section v-else-if="!rinci" class="rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-buka">
        <h2 id="judul-buka" class="font-judul text-lg font-bold">Buka shift</h2>
        <p class="mt-1 text-sm text-muted">Isi modal awal: uang tunai yang ada di laci sebelum mulai berjualan (boleh 0). Shift tidak tertutup sendiri; kamu menutupnya setelah selesai.</p>
        <p
          class="angka mt-3 min-h-14 rounded-tombol bg-paper px-4 py-3 text-2xl"
          :class="teksModal !== '' ? 'font-bold' : 'font-normal text-muted'"
          aria-live="polite"
        >
          {{ teksModal !== '' ? formatRupiah(modal) : 'Isi modal awal (boleh 0)' }}
        </p>
        <div class="mt-3">
          <PapanAngka
            :nonaktif="sibukBuka"
            tangkap-enter
            @digit="(d) => (teksModal = tambahDigitBoleh0(teksModal, d))"
            @hapus="teksModal = hapusDigitUang(teksModal)"
            @enter="buka"
          />
        </div>
        <div v-if="galatBuka" class="mt-3 rounded-tombol border border-bad p-3 text-bad" role="alert">
          <p class="flex items-start gap-2 font-medium"><PhWarning :size="22" class="mt-0.5 shrink-0" aria-hidden="true" />{{ galatBuka }}</p>
        </div>
        <Tombol class="mt-3 w-full" :disabled="sibukBuka" @click="buka">{{ sibukBuka ? 'Membuka…' : 'Buka shift' }}</Tombol>
      </section>

      <!-- Ada shift terbuka -->
      <section v-else class="rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-berjalan">
        <h2 id="judul-berjalan" class="font-judul text-lg font-bold">Shift berjalan</h2>
        <p class="mt-1 flex items-center gap-2 text-sm" :class="rinci.kemarin ? 'font-medium text-warn' : 'text-muted'">
          <PhClockCountdown :size="18" aria-hidden="true" />{{ labelBuka(rinci) }}<template v-if="rinci.kemarin"> dan belum ditutup</template>
        </p>
        <ul class="mt-3 text-sm">
          <li class="angka flex justify-between py-1"><span>Modal awal</span><span>{{ formatRupiah(rinci.modal_awal) }}</span></li>
          <li class="angka flex justify-between py-1"><span>Transaksi</span><span>{{ rinci.berjalan.jumlah }}<template v-if="rinci.berjalan.batal"> ({{ rinci.berjalan.batal }} batal)</template></span></li>
          <li class="angka flex justify-between py-1"><span>Penjualan tunai</span><span>{{ formatRupiah(rinci.berjalan.tunai) }}</span></li>
          <li class="angka flex justify-between py-1"><span>Penjualan QRIS</span><span>{{ formatRupiah(rinci.berjalan.qris) }}</span></li>
          <li class="angka flex justify-between border-t border-line py-1 font-bold"><span>Seharusnya di laci</span><span>{{ formatRupiah(rinci.berjalan.seharusnya) }}</span></li>
        </ul>
        <Tombol class="mt-3 w-full" @click="mintaTutupSendiri">Tutup shift</Tombol>
      </section>

      <!-- Pemilik: semua shift -->
      <section v-if="auth.pemilik" class="rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-semua">
        <div class="flex flex-wrap items-center gap-2">
          <h2 id="judul-semua" class="font-judul text-lg font-bold">Semua shift</h2>
          <label class="ml-auto">
            <span class="sr-only">Pilih tanggal</span>
            <input v-model="tanggal" type="date" :max="hariIni()" class="min-h-11 rounded-full border border-line bg-white px-3 text-sm" @change="ubahTanggal" />
          </label>
        </div>
        <p v-if="memuatDaftar && !daftar.length" class="mt-3 text-muted" aria-busy="true">Memuat…</p>
        <p v-else-if="galatDaftar" class="mt-3 text-bad" role="alert">{{ galatDaftar }}</p>
        <p v-else-if="!daftar.length" class="mt-3 rounded-tombol bg-paper p-4 text-center text-muted">Belum ada shift pada tanggal ini.</p>
        <ul v-else class="mt-3 flex flex-col gap-3">
          <li v-for="s in daftar" :key="s.id" class="rounded-tombol bg-paper p-3">
            <div class="flex items-center justify-between gap-2">
              <p class="min-w-0 truncate font-medium">{{ s.nama_kasir }}</p>
              <span v-if="s.status === 'buka'" class="shrink-0 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-warn">Terbuka</span>
              <span v-else class="shrink-0 rounded-full bg-white px-2 py-0.5 text-xs font-medium text-muted">Ditutup</span>
            </div>
            <p class="text-sm text-muted">
              {{ labelBuka(s) }}<template v-if="s.status === 'tutup'"> · ditutup {{ jamDari(s.tutup) }}<template v-if="s.paksa"> oleh {{ s.ditutup_oleh }} (tutup paksa)</template></template>
            </p>
            <ul class="mt-2 text-sm">
              <li class="angka flex justify-between"><span>Modal awal</span><span>{{ formatRupiah(s.modal_awal) }}</span></li>
              <template v-if="s.status === 'buka'">
                <li class="angka flex justify-between"><span>Tunai ({{ s.berjalan.jumlah }} transaksi)</span><span>{{ formatRupiah(s.berjalan.tunai) }}</span></li>
                <li class="angka flex justify-between"><span>QRIS</span><span>{{ formatRupiah(s.berjalan.qris) }}</span></li>
              </template>
              <template v-else>
                <li class="angka flex justify-between"><span>Tunai menurut sistem</span><span>{{ formatRupiah(s.tunai_sistem) }}</span></li>
                <li class="angka flex justify-between"><span>QRIS</span><span>{{ formatRupiah(s.qris_sistem) }}</span></li>
                <li class="angka flex justify-between"><span>Dihitung di laci</span><span>{{ formatRupiah(s.tunai_hitung) }}</span></li>
                <li class="angka flex justify-between font-bold" :class="s.selisih === 0 ? '' : 'text-warn'">
                  <span class="flex items-center gap-1"><PhCheckCircle v-if="s.selisih === 0" :size="16" aria-hidden="true" /><PhWarning v-else :size="16" aria-hidden="true" />Selisih</span>
                  <span>{{ teksSelisih(s.selisih) }}</span>
                </li>
              </template>
            </ul>
            <p v-if="s.catatan" class="mt-1 text-sm">Catatan: {{ s.catatan }}</p>
            <p v-if="s.koreksi" class="mt-1 rounded-tombol bg-white p-2 text-xs text-warn">{{ teksKoreksi(s.koreksi) }}</p>
            <Tombol v-if="s.status === 'buka'" varian="kedua" class="mt-2 w-full" @click="mintaTutupPaksa(s)">
              {{ s.id_kasir === auth.id ? 'Tutup shift ini' : 'Tutup paksa' }}
            </Tombol>
          </li>
        </ul>
      </section>
    </div>

    <LembarBawah :buka="!!yangDitutup" :judul="yangDitutup && yangDitutup.paksa ? 'Tutup paksa shift' : 'Tutup shift'" penuh @tutup="yangDitutup = null">
      <TutupShift v-if="yangDitutup" :shift="yangDitutup.shift" :paksa="yangDitutup.paksa" @selesai="selesaiTutup" />
    </LembarBawah>
    <PitaPesan :teks="pesan" />
  </Kerangka>
</template>
