<script setup>
import { computed, ref } from 'vue'
import { PhArrowClockwise, PhCopy, PhTrash, PhWarning } from '@phosphor-icons/vue'
import { STATUS, teksRincian } from '../lib/antrean'
import { formatRupiah } from '../lib/uang'
import { tanggalJamDari } from '../lib/tanggal'
import { useAntreanStore } from '../stores/antrean'
import { useKoneksiStore } from '../stores/koneksi'
import Konfirmasi from './Konfirmasi.vue'
import LembarBawah from './LembarBawah.vue'
import Tombol from './Tombol.vue'

defineProps({ buka: Boolean })
const emit = defineEmits(['tutup'])
const antrean = useAntreanStore()
const koneksi = useKoneksiStore()

const buang = ref(null) // id yang akan dibuang (menunggu konfirmasi)
const tersalin = ref('')
const daftar = computed(() => [...antrean.milikku].sort((a, b) => a.dibuat_ms - b.dibuat_ms))
const lain = computed(() => antrean.ringkas)

const label = { [STATUS.MENUNGGU]: 'Menunggu dikirim', [STATUS.MENGIRIM]: 'Sedang dikirim', [STATUS.DITOLAK]: 'Ditolak server' }

async function salin(e) {
  try {
    await navigator.clipboard.writeText(teksRincian(e))
    tersalin.value = e.id
  } catch {
    tersalin.value = ''
  }
}
async function yaBuang() {
  await antrean.buang(buang.value)
  buang.value = null
}
</script>

<template>
  <LembarBawah :buka="buka" judul="Penjualan di HP ini" @tutup="emit('tutup')">
    <div class="flex flex-col gap-3">
      <p v-if="!daftar.length" class="rounded-kartu bg-white p-4 text-sm text-muted shadow-kartu">
        Semua penjualan sudah terkirim ke server.
      </p>
      <ul v-else class="flex flex-col gap-2">
        <li v-for="e in daftar" :key="e.id" class="rounded-kartu bg-white p-4 text-sm shadow-kartu">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="font-medium">{{ tanggalJamDari(e.waktu) }} · {{ e.metode === 'qris' ? 'QRIS' : 'Tunai' }}</p>
              <p class="break-words text-muted">{{ e.item.map((b) => `${b.nama} × ${b.jumlah}`).join(', ') }}</p>
            </div>
            <p class="angka shrink-0 font-bold">{{ formatRupiah(e.total) }}</p>
          </div>
          <p class="mt-2 font-medium" :class="e.status === 'ditolak' ? 'text-bad' : 'text-muted'">
            <PhWarning v-if="e.status === 'ditolak'" :size="18" class="mr-1 inline" aria-hidden="true" />{{ label[e.status] }}
          </p>
          <p v-if="e.status === 'ditolak'" class="mt-1 break-words text-bad">{{ e.galat }}</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <button
              v-if="e.status === 'ditolak'"
              type="button"
              class="flex min-h-12 items-center gap-2 rounded-tombol border border-ink px-3 font-bold"
              @click="antrean.kirimUlang(e.id)"
            >
              <PhArrowClockwise :size="20" aria-hidden="true" />Kirim ulang
            </button>
            <button
              v-if="e.status === 'ditolak'"
              type="button"
              class="flex min-h-12 items-center gap-2 rounded-tombol border border-ink px-3 font-bold"
              @click="salin(e)"
            >
              <PhCopy :size="20" aria-hidden="true" />{{ tersalin === e.id ? 'Tersalin' : 'Salin rincian' }}
            </button>
            <button
              v-if="e.status !== 'mengirim'"
              type="button"
              class="flex min-h-12 items-center gap-2 rounded-tombol border border-bad px-3 font-bold text-bad"
              @click="buang = e.id"
            >
              <PhTrash :size="20" aria-hidden="true" />Buang
            </button>
          </div>
        </li>
      </ul>
      <p v-if="lain.milikLain" class="rounded-tombol bg-white p-3 text-sm text-muted shadow-kartu">
        Ada {{ lain.milikLain }} penjualan milik {{ lain.namaLain.join(', ') }} di HP ini. Penjualan itu hanya terkirim saat
        pemiliknya masuk.
      </p>
      <Tombol v-if="daftar.some((e) => e.status === 'menunggu')" :disabled="!koneksi.tersambung || antrean.sedangMengirim" @click="antrean.sinkron()">
        {{ antrean.sedangMengirim ? 'Mengirim…' : 'Kirim sekarang' }}
      </Tombol>
    </div>

    <Konfirmasi
      :buka="!!buang"
      judul="Buang penjualan ini?"
      pesan="Penjualan ini tidak akan pernah masuk ke laporan. Salin rinciannya dulu bila perlu dicatat ulang. Ini tidak bisa dibatalkan."
      label-ya="Buang"
      bahaya
      @ya="yaBuang"
      @batal="buang = null"
    />
  </LembarBawah>
</template>
