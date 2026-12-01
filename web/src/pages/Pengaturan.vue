<script setup>
import { computed, onMounted, ref } from 'vue'
import { PhCheckCircle, PhCloudArrowUp, PhWarning } from '@phosphor-icons/vue'
import { useAuthStore } from '../stores/auth'
import { useTurStore } from '../stores/tur'
import { formDariPengaturan, perubahanPengaturan, validasiPengaturan, BATAS_PENGATURAN } from '../lib/pengaturan'
import { tanggalJamDari } from '../lib/tanggal'
import { usePesan } from '../lib/pesan'
import Kerangka from '../components/Kerangka.vue'
import KakiVersi from '../components/KakiVersi.vue'
import KartuPasang from '../components/KartuPasang.vue'
import { usePwaStore } from '../stores/pwa'
import KolomForm from '../components/KolomForm.vue'
import Konfirmasi from '../components/Konfirmasi.vue'
import KelolaKasir from '../components/KelolaKasir.vue'
import PengaturanQris from '../components/PengaturanQris.vue'
import PitaPesan from '../components/PitaPesan.vue'
import Tombol from '../components/Tombol.vue'

const auth = useAuthStore()
const tur = useTurStore()
const pwa = usePwaStore()
const { pesan, tampil } = usePesan()

const tersimpan = ref(null) // pengaturan dari server
const versiAplikasi = __VERSI_APLIKASI__
const form = ref(formDariPengaturan({}))
const galat = ref({})
const galatServer = ref('')
const memuat = ref(true)
const galatMuat = ref('')
const sibuk = ref(false)
const tanyaCadangan = ref(false)
const sibukCadangan = ref(false)
const galatCadangan = ref('')

async function muat() {
  memuat.value = true
  galatMuat.value = ''
  const r = await auth.kirim('ambilPengaturan')
  memuat.value = false
  if (r.ok) {
    tersimpan.value = r.data.pengaturan
    form.value = formDariPengaturan(r.data.pengaturan)
  } else galatMuat.value = r.galat || 'Pengaturan belum dimuat.'
}
onMounted(muat)

const perubahan = computed(() => (tersimpan.value ? perubahanPengaturan(tersimpan.value, form.value) : {}))
const adaPerubahan = computed(() => Object.keys(perubahan.value).length > 0)

async function simpan() {
  if (sibuk.value || !adaPerubahan.value) return
  galat.value = validasiPengaturan(form.value)
  if (Object.keys(galat.value).length) return
  sibuk.value = true
  galatServer.value = ''
  const r = await auth.kirim('simpanPengaturan', perubahan.value)
  sibuk.value = false
  if (!r.ok) {
    galatServer.value = r.galat || 'Gagal menyimpan. Coba lagi.'
    return
  }
  tersimpan.value = r.data.pengaturan
  form.value = formDariPengaturan(r.data.pengaturan)
  tampil('Pengaturan disimpan.')
}

async function cadangkan() {
  sibukCadangan.value = true
  galatCadangan.value = ''
  const r = await auth.kirim('cadangkan')
  sibukCadangan.value = false
  if (!r.ok) {
    galatCadangan.value = r.galat || 'Cadangan gagal. Coba lagi.'
    return
  }
  tanyaCadangan.value = false
  tersimpan.value = { ...tersimpan.value, terakhir_cadangan: r.data.waktu }
  tampil('Cadangan dibuat di Google Drive.')
}

const waktuLaporan = computed(() => tanggalJamDari(tersimpan.value?.terakhir_laporan) || 'Belum pernah')
const waktuCadangan = computed(() => tanggalJamDari(tersimpan.value?.terakhir_cadangan) || 'Belum pernah')
</script>

<template>
  <Kerangka>
    <h1 class="sr-only">Pengaturan</h1>
    <div v-if="memuat" class="mx-auto grid max-w-[960px] gap-4 lg:grid-cols-2" aria-busy="true">
      <div v-for="i in 2" :key="i" class="h-64 rounded-kartu bg-line/60 motion-safe:animate-pulse"></div>
    </div>
    <div v-else-if="galatMuat" class="mx-auto max-w-[480px] rounded-kartu bg-white p-6 text-center shadow-kartu" role="alert">
      <p class="font-medium text-bad">{{ galatMuat }}</p>
      <Tombol class="mt-3" @click="muat">Coba lagi</Tombol>
    </div>

    <div v-else class="mx-auto grid max-w-[960px] items-start gap-4 pb-4 lg:grid-cols-2">
      <section class="rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-usaha">
        <h2 id="judul-usaha" class="font-judul text-xl font-bold">Usaha dan laporan</h2>
        <form class="mt-4 flex flex-col gap-4" novalidate @submit.prevent="simpan">
          <KolomForm v-model="form.nama_usaha" label="Nama usaha" :maxlength="BATAS_PENGATURAN.nama" :galat="galat.nama_usaha" />
          <KolomForm
            v-model="form.email_pemilik"
            label="Email pemilik"
            tipe-input="email"
            :maxlength="BATAS_PENGATURAN.email"
            bantuan="Laporan harian dan peringatan stok dikirim ke sini. Kosongkan bila tidak ingin menerima email."
            :galat="galat.email_pemilik"
          />
          <div>
            <label for="jam-laporan" class="text-sm font-medium">Jam laporan harian</label>
            <input
              id="jam-laporan"
              v-model="form.jam_laporan"
              type="time"
              class="angka mt-1 h-12 w-full rounded-tombol border bg-white px-3 text-base"
              :class="galat.jam_laporan ? 'border-bad' : 'border-line'"
              :aria-invalid="!!galat.jam_laporan"
            />
            <p v-if="galat.jam_laporan" class="mt-1 text-sm text-bad" role="alert">{{ galat.jam_laporan }}</p>
            <p v-else class="mt-1 text-sm text-muted">Email tiba paling lambat sekitar 15 menit setelah jam ini.</p>
          </div>
          <p class="text-sm text-muted">
            Laporan terakhir dikirim: <span class="font-medium text-ink">{{ waktuLaporan }}</span>
          </p>
          <div v-if="galatServer" class="rounded-tombol border border-bad p-3 text-bad" role="alert">
            <p class="flex items-start gap-2 font-medium"><PhWarning :size="22" class="mt-0.5 shrink-0" aria-hidden="true" />{{ galatServer }}</p>
          </div>
          <Tombol type="submit" :disabled="sibuk || !adaPerubahan">{{ sibuk ? 'Menyimpan…' : 'Simpan pengaturan' }}</Tombol>
        </form>
      </section>

      <div class="flex flex-col gap-4">
        <KartuPasang />
        <PengaturanQris @pesan="tampil" />
        <KelolaKasir @pesan="tampil" />
        <section class="rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-cadangan">
          <h2 id="judul-cadangan" class="font-judul text-xl font-bold">Cadangan data</h2>
          <p class="mt-1 text-sm text-muted">
            Salinan seluruh data disimpan otomatis ke Google Drive tiap 7 hari, di folder "Cadangan Itungin". Delapan salinan terbaru
            disimpan; yang lebih lama dipindah ke sampah Drive.
          </p>
          <p class="mt-3 flex items-center gap-2 text-sm">
            <PhCheckCircle :size="18" aria-hidden="true" />Cadangan terakhir: <span class="font-medium">{{ waktuCadangan }}</span>
          </p>
          <Tombol class="mt-3 flex w-full items-center justify-center gap-2" varian="kedua" @click="tanyaCadangan = true">
            <PhCloudArrowUp :size="22" aria-hidden="true" />Cadangkan sekarang
          </Tombol>
        </section>

        <section class="rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-tentang">
          <h2 id="judul-tentang" class="font-judul text-xl font-bold">Tentang aplikasi</h2>
          <p class="mt-1 text-sm text-muted">Aplikasi v{{ versiAplikasi }} · Skrip v{{ tersimpan?.versi_skrip || '?' }}</p>
          <p v-if="tersimpan?.versi_skrip && tersimpan?.versi_skrip !== versiAplikasi" class="mt-2 rounded-tombol border border-warn bg-white p-3 text-sm text-warn" role="status">
            Versi skrip berbeda dari aplikasi. Perbarui skrip mengikuti panduan.
          </p>
          <Tombol class="mt-3 w-full" varian="kedua" @click="tur.buka()">Lihat tur lagi</Tombol>
          <Tombol v-if="pwa.bisaPasang" class="mt-2 w-full" varian="kedua" @click="pwa.pasang()">Pasang aplikasi</Tombol>
          <p v-else-if="pwa.petunjukIos" class="mt-2 text-sm text-muted">Untuk memasang: ketuk Bagikan, lalu Tambah ke Layar Utama.</p>
          <p v-else-if="pwa.terpasang" class="mt-2 text-sm text-muted">Aplikasi sudah terpasang di perangkat ini.</p>
        </section>
      </div>
    </div>

    <Konfirmasi
      :buka="tanyaCadangan"
      judul="Cadangkan sekarang?"
      pesan="Seluruh data disalin ke folder Cadangan Itungin di Google Drive. Ini memakan beberapa detik."
      label-ya="Cadangkan"
      :sibuk="sibukCadangan"
      @ya="cadangkan"
      @batal="tanyaCadangan = false"
    >
      <p v-if="galatCadangan" class="text-sm text-bad" role="alert">{{ galatCadangan }}</p>
    </Konfirmasi>
    <KakiVersi class="mt-6 pb-2" />
    <PitaPesan :teks="pesan" />
  </Kerangka>
</template>
