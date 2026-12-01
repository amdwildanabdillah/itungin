<script setup>
import { computed, ref } from 'vue'
import { PhArrowDown, PhArrowUp, PhCheckCircle, PhWarning } from '@phosphor-icons/vue'
import { useAntreanStore } from '../stores/antrean'
import { useAuthStore } from '../stores/auth'
import { useKoneksiStore } from '../stores/koneksi'
import { formatRupiah } from '../lib/uang'
import { hapusDigitUang, nilaiUang, tambahDigitBoleh0 } from '../lib/hitung'
import { hitungLaci, perluCatatan, teksSelisih } from '../lib/shift'
import PapanAngka from './PapanAngka.vue'
import Konfirmasi from './Konfirmasi.vue'
import Tombol from './Tombol.vue'

// shift: { id, nama_kasir, modal_awal, berjalan: { jumlah, batal, tunai, qris, seharusnya } }. paksa = pemilik menutup shift orang lain.
const props = defineProps({ shift: { type: Object, required: true }, paksa: Boolean })
const emit = defineEmits(['selesai'])
const auth = useAuthStore()
const antrean = useAntreanStore()
const koneksi = useKoneksiStore()
// Shift tidak boleh ditutup selama masih ada penjualan shift ini yang belum terkirim: angka laci harus lengkap.
const tertunda = computed(() => antrean.untukShift(props.shift.id))
const terblokir = computed(() => tertunda.value > 0 || !koneksi.tersambung)

const teks = ref('')
const catatan = ref('')
const galat = ref('')
const galatCatatan = ref('')
const sibuk = ref(false)
const tanya = ref(false)
const hasil = ref(null)

const hitungan = computed(() => nilaiUang(teks.value))
// Kosong dan "0" berbeda: "0" yang diketik berarti laci memang kosong, dan dihitung sebagai terisi.
const terisi = computed(() => teks.value !== '')
const laci = computed(() => hitungLaci(props.shift.berjalan.seharusnya, hitungan.value))
const butuhCatatan = computed(() => terisi.value && perluCatatan(laci.value.selisih))

function digit(d) {
  teks.value = tambahDigitBoleh0(teks.value, d)
}
function hapus() {
  teks.value = hapusDigitUang(teks.value)
}

function mintaTutup() {
  if (terblokir.value) return
  galat.value = ''
  galatCatatan.value = ''
  if (teks.value === '') {
    galat.value = 'Isi uang tunai yang ada di laci (isi 0 bila kosong).'
    return
  }
  if (butuhCatatan.value && !catatan.value.trim()) {
    galatCatatan.value = 'Isi catatan karena uang laci tidak sama dengan hitungan sistem.'
    return
  }
  tanya.value = true
}

async function tutup() {
  sibuk.value = true
  const r = await auth.kirim('tutupShift', { id: props.shift.id, tunai_hitung: hitungan.value, catatan: catatan.value.trim() })
  sibuk.value = false
  tanya.value = false
  if (r.ok) {
    hasil.value = { ...r.data.shift, ringkas: r.data.ringkas }
    return
  }
  galat.value = r.galat || 'Gagal menutup shift. Coba lagi.'
  if (r.data?.perluCatatan) galatCatatan.value = r.galat
}
</script>

<template>
  <!-- Hasil akhir: angka yang dibekukan server -->
  <div v-if="hasil" class="flex flex-col gap-4">
    <div class="flex flex-col items-center gap-2 rounded-kartu bg-white p-5 text-center shadow-kartu">
      <span class="flex h-14 w-14 items-center justify-center rounded-full bg-lime">
        <PhCheckCircle :size="34" weight="fill" aria-hidden="true" />
      </span>
      <p class="font-judul text-xl font-bold">Shift ditutup</p>
      <p class="text-sm text-muted">{{ hasil.nama_kasir }}</p>
      <p class="angka font-judul text-3xl font-bold" :class="hasil.selisih === 0 ? '' : 'text-warn'">{{ teksSelisih(hasil.selisih) }}</p>
    </div>
    <ul class="rounded-kartu bg-white p-4 text-sm shadow-kartu">
      <li class="angka flex justify-between py-1"><span>Modal awal</span><span>{{ formatRupiah(hasil.modal_awal) }}</span></li>
      <li class="angka flex justify-between py-1"><span>Penjualan tunai</span><span>{{ formatRupiah(hasil.tunai_sistem) }}</span></li>
      <li class="angka flex justify-between border-t border-line py-1 font-bold"><span>Seharusnya di laci</span><span>{{ formatRupiah(hasil.modal_awal + hasil.tunai_sistem) }}</span></li>
      <li class="angka flex justify-between py-1"><span>Dihitung di laci</span><span>{{ formatRupiah(hasil.tunai_hitung) }}</span></li>
      <li class="angka mt-2 flex justify-between border-t border-line py-1"><span>Penjualan QRIS</span><span>{{ formatRupiah(hasil.qris_sistem) }}</span></li>
      <li class="angka flex justify-between py-1 text-muted"><span>Transaksi</span><span>{{ hasil.ringkas.jumlah }}</span></li>
    </ul>
    <p v-if="hasil.catatan" class="rounded-tombol bg-paper p-3 text-sm">Catatan: {{ hasil.catatan }}</p>
    <Tombol @click="emit('selesai')">Selesai</Tombol>
  </div>

  <div v-else class="flex flex-col gap-4">
    <p v-if="paksa" class="rounded-tombol bg-paper p-3 text-sm">
      Kamu menutup shift <strong>{{ shift.nama_kasir }}</strong> sebagai pemilik. Hitung uang di laci miliknya lalu isi di bawah.
    </p>
    <ul class="rounded-kartu bg-white p-4 text-sm shadow-kartu">
      <li class="angka flex justify-between py-1"><span>Modal awal</span><span>{{ formatRupiah(shift.modal_awal) }}</span></li>
      <li class="angka flex justify-between py-1"><span>Penjualan tunai ({{ shift.berjalan.jumlah }} transaksi)</span><span>{{ formatRupiah(shift.berjalan.tunai) }}</span></li>
      <li v-if="terisi" class="angka flex justify-between border-t border-line py-1 font-bold"><span>Seharusnya di laci</span><span>{{ formatRupiah(shift.berjalan.seharusnya) }}</span></li>
      <li class="angka flex justify-between border-t border-line py-1 text-muted" :class="terisi ? 'mt-2' : ''"><span>Penjualan QRIS</span><span>{{ formatRupiah(shift.berjalan.qris) }}</span></li>
    </ul>

    <div>
      <p class="text-sm text-muted">Uang tunai di laci</p>
      <p
        class="angka mt-1 min-h-14 rounded-tombol bg-white px-4 py-3 text-2xl shadow-kartu"
        :class="terisi ? 'font-bold' : 'font-normal text-muted'"
        aria-live="polite"
      >
        {{ terisi ? formatRupiah(hitungan) : 'Isi hitungan laci' }}
      </p>
    </div>

    <div
      v-if="terisi"
      class="flex items-center gap-3 rounded-tombol px-4 py-3"
      :class="laci.arah === 'pas' ? 'bg-lime text-ink' : 'bg-white text-warn shadow-kartu'"
      role="status"
    >
      <PhCheckCircle v-if="laci.arah === 'pas'" :size="28" aria-hidden="true" />
      <PhArrowUp v-else-if="laci.arah === 'lebih'" :size="28" aria-hidden="true" />
      <PhArrowDown v-else :size="28" aria-hidden="true" />
      <div>
        <p class="text-sm font-medium">Selisih</p>
        <p class="angka text-2xl font-bold">{{ teksSelisih(laci.selisih) }}</p>
      </div>
    </div>

    <div v-if="butuhCatatan">
      <label for="catatan-shift" class="text-sm font-medium">Catatan (wajib karena ada selisih)</label>
      <input
        id="catatan-shift"
        v-model="catatan"
        maxlength="200"
        autocomplete="off"
        class="mt-1 h-12 w-full rounded-tombol border bg-white px-3 text-base"
        :class="galatCatatan ? 'border-bad' : 'border-line'"
        :aria-invalid="!!galatCatatan"
      />
      <p v-if="galatCatatan" class="mt-1 text-sm text-bad" role="alert">{{ galatCatatan }}</p>
    </div>

    <div v-if="galat" class="rounded-tombol border border-bad p-3 text-bad" role="alert">
      <p class="flex items-start gap-2 font-medium"><PhWarning :size="22" class="mt-0.5 shrink-0" aria-hidden="true" />{{ galat }}</p>
    </div>

    <p v-if="terblokir" class="rounded-tombol border border-warn bg-white p-3 text-sm font-medium text-warn" role="status">
      {{ tertunda ? `Masih ada ${tertunda} penjualan shift ini yang belum terkirim. Tunggu sampai terkirim, lalu tutup shift.` : 'HP sedang offline. Shift hanya bisa ditutup saat tersambung.' }}
    </p>
    <PapanAngka :nonaktif="sibuk" :keyboard="!tanya" tangkap-enter @digit="digit" @hapus="hapus" @enter="mintaTutup" />
    <Tombol :disabled="sibuk || terblokir" @click="mintaTutup">Tutup shift</Tombol>

    <Konfirmasi
      :buka="tanya"
      judul="Tutup shift?"
      :pesan="`Uang di laci ${formatRupiah(hitungan)}. Selisih: ${teksSelisih(laci.selisih)}. Setelah ditutup, angkanya dibekukan dan tidak bisa diubah.`"
      label-ya="Tutup shift"
      :sibuk="sibuk"
      @ya="tutup"
      @batal="tanya = false"
    />
  </div>
</template>
