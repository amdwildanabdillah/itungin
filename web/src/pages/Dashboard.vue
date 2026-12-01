<script setup>
import { computed, onMounted, ref } from 'vue'
import { PhArrowClockwise, PhCheckCircle, PhClockCountdown, PhWarningCircle } from '@phosphor-icons/vue'
import { useAuthStore } from '../stores/auth'
import { formatRupiah } from '../lib/uang'
import { jamDari, labelPendek } from '../lib/tanggal'
import { teksSelisih } from '../lib/shift'
import {
  formatRingkas, labelJam, potong, rentangJam, ringkasanJam, ringkasanOmzet, selisihTeks, tampilkanLabel,
} from '../lib/dashboard'
import Kerangka from '../components/Kerangka.vue'
import KartuAngka from '../components/KartuAngka.vue'
import GrafikBatang from '../components/GrafikBatang.vue'
import Tombol from '../components/Tombol.vue'

const auth = useAuthStore()
const data = ref(null)
const memuat = ref(true) // muat pertama: kerangka
const segarkan = ref(false) // muat ulang: isi lama tetap tampil, agak pudar
const galat = ref('')
const periode = ref(7)

async function muat(segar = false) {
  if (data.value) segarkan.value = true
  else memuat.value = true
  galat.value = ''
  const r = await auth.kirim('dashboard', segar ? { segar: true } : {})
  memuat.value = false
  segarkan.value = false
  if (r.ok) data.value = r.data
  else galat.value = r.galat || 'Dashboard belum bisa dimuat.'
}
onMounted(() => muat())

const adaPenjualan = computed(() => !!data.value && data.value.omzetHarian.some((v) => v > 0))
const jamDiperbarui = computed(() => (data.value ? jamDari(data.value.dibuat) : ''))

const angka = computed(() => {
  const h = data.value.hariIni
  const k = data.value.kemarin
  return {
    omzet: { nilai: formatRupiah(h.omzet), delta: selisihTeks(h.omzet, k.omzet) },
    untung: {
      nilai: formatRupiah(h.untung),
      delta: selisihTeks(h.untung, k.untung),
      catatan: h.tanpaModal ? 'Ada barang bermodal Rp0, untung belum akurat.' : '',
    },
    jumlah: { nilai: String(h.jumlah), delta: selisihTeks(h.jumlah, k.jumlah, 'jumlah') },
  }
})

const labelSumbu = (t) => labelPendek(t).split(' ').slice(0, 2).join(' ')

const dataOmzet = computed(() => {
  const t = potong(data.value.tanggal, periode.value)
  const v = potong(data.value.omzetHarian, periode.value)
  return t.map((tgl, i) => ({
    kunci: tgl,
    label: labelSumbu(tgl),
    tampilLabel: tampilkanLabel(i, t.length),
    nilai: v[i],
    teks: `${labelPendek(tgl)}${i === t.length - 1 ? ' (hari ini)' : ''}: ${formatRupiah(v[i])}`,
    labelPenuh: labelPendek(tgl) + (i === t.length - 1 ? ' (hari ini)' : ''),
    nilaiTeks: formatRupiah(v[i]),
  }))
})
const ringkasOmzet = computed(() =>
  ringkasanOmzet(potong(data.value.tanggal, periode.value), potong(data.value.omzetHarian, periode.value)),
)
const omzetPeriode = computed(() => potong(data.value.omzetHarian, periode.value).reduce((a, b) => a + b, 0))

const hitungJam = computed(() => data.value.jam[`p${periode.value}`])
const dataJam = computed(() => {
  const r = rentangJam(hitungJam.value)
  if (!r) return []
  const hasil = []
  for (let h = r.dari; h <= r.sampai; h++) {
    const n = hitungJam.value[h]
    hasil.push({
      kunci: h,
      label: String(h),
      tampilLabel: h % 2 === 0,
      nilai: n,
      teks: `${labelJam(h)} sampai ${String(h).padStart(2, '0')}.59: ${n} transaksi`,
      labelPenuh: `${labelJam(h)}`,
      nilaiTeks: `${n} transaksi`,
    })
  }
  return hasil
})

const terlaris = computed(() => data.value.terlaris[`p${periode.value}`])
const terlarisMaks = computed(() => Math.max(1, ...terlaris.value.map((b) => b.jumlah)))
const menipisTampil = computed(() => data.value.menipis.slice(0, 6))
const menipisSisa = computed(() => data.value.jumlahMenipis - menipisTampil.value.length)
</script>

<template>
  <Kerangka>
    <div class="mx-auto max-w-[1100px] pb-4">
      <div class="flex items-center gap-2">
        <h1 class="font-judul text-xl font-bold">Dashboard</h1>
        <p v-if="jamDiperbarui" class="ml-auto text-sm text-muted">Diperbarui {{ jamDiperbarui }}</p>
        <button
          type="button"
          class="flex h-12 w-12 shrink-0 items-center justify-center rounded-tombol bg-white shadow-kartu disabled:opacity-50"
          :class="jamDiperbarui ? '' : 'ml-auto'"
          aria-label="Perbarui dashboard"
          :disabled="memuat || segarkan"
          @click="muat(true)"
        >
          <PhArrowClockwise :size="22" :class="segarkan ? 'motion-safe:animate-spin' : ''" aria-hidden="true" />
        </button>
      </div>

      <!-- Memuat pertama kali -->
      <div v-if="memuat" class="mt-4 flex flex-col gap-4" aria-busy="true">
        <div class="h-28 rounded-kartu bg-line/60 motion-safe:animate-pulse"></div>
        <div class="h-64 rounded-kartu bg-line/60 motion-safe:animate-pulse"></div>
      </div>
      <div v-else-if="galat && !data" class="mt-4 rounded-kartu bg-white p-6 text-center shadow-kartu" role="alert">
        <p class="font-medium text-bad">{{ galat }}</p>
        <Tombol class="mt-3" @click="muat()">Coba lagi</Tombol>
      </div>

      <div v-else-if="data" :class="segarkan ? 'opacity-60 transition-opacity' : 'transition-opacity'" :aria-busy="segarkan">
        <p v-if="galat" class="mt-3 rounded-tombol border border-warn bg-white p-3 text-sm text-warn" role="status">
          Belum diperbarui: {{ galat }}
        </p>

        <!-- Tiga angka hari ini -->
        <!-- HP: Omzet dan Untung berdampingan, Transaksi di baris sendiri, tanpa geser ke samping (satu per baris di bawah 340 px). -->
        <div class="mt-4 grid grid-cols-2 gap-3 max-[339px]:grid-cols-1 lg:grid-cols-3">
          <KartuAngka label="Omzet hari ini" :nilai="angka.omzet.nilai" :delta="angka.omzet.delta" aksen besar />
          <KartuAngka label="Untung hari ini" :nilai="angka.untung.nilai" :delta="angka.untung.delta" :catatan="angka.untung.catatan" />
          <KartuAngka class="col-span-2 max-[339px]:col-span-1 lg:col-span-1" label="Transaksi hari ini" :nilai="angka.jumlah.nilai" :delta="angka.jumlah.delta" />
        </div>

        <!-- Pembayaran, per kasir, dan shift hari ini -->
        <div class="mt-4 grid gap-4 lg:grid-cols-3">
          <section class="rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-bayar">
            <h2 id="judul-bayar" class="font-judul text-lg font-bold">Pembayaran hari ini</h2>
            <ul class="angka mt-2 text-sm">
              <li class="flex justify-between py-1"><span>Tunai</span><span class="font-bold">{{ formatRupiah(data.hariIni.tunai) }}</span></li>
              <li class="flex justify-between py-1"><span>QRIS</span><span class="font-bold">{{ formatRupiah(data.hariIni.qris) }}</span></li>
            </ul>
            <p class="mt-1 text-xs text-muted">QRIS dicatat kasir setelah melihat uang masuk. Cocokkan dengan aplikasi pembayaranmu.</p>
          </section>

          <section class="rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-kasir-hari">
            <h2 id="judul-kasir-hari" class="font-judul text-lg font-bold">Per kasir hari ini</h2>
            <p v-if="!data.perKasirHariIni.length" class="mt-2 text-muted">Belum ada penjualan hari ini.</p>
            <ul v-else class="mt-2 flex flex-col gap-2 text-sm">
              <li v-for="k in data.perKasirHariIni" :key="k.nama">
                <div class="flex items-baseline justify-between gap-2"><span class="min-w-0 truncate font-medium">{{ k.nama }}</span><span class="angka shrink-0 font-bold">{{ formatRupiah(k.omzet) }}</span></div>
                <p class="angka text-xs text-muted">{{ k.jumlah }} transaksi · tunai {{ formatRupiah(k.tunai) }} · QRIS {{ formatRupiah(k.qris) }}</p>
              </li>
            </ul>
          </section>

          <section class="rounded-kartu bg-white p-4 shadow-kartu" aria-labelledby="judul-shift-hari">
            <h2 id="judul-shift-hari" class="font-judul text-lg font-bold">Shift</h2>
            <p v-if="!data.shift.ditutup.length && !data.shift.belumDitutup.length" class="mt-2 text-muted">Belum ada shift hari ini.</p>
            <ul v-else class="mt-2 flex flex-col gap-2 text-sm">
              <li v-for="s in data.shift.belumDitutup" :key="'b' + s.nama + s.sejak" class="flex items-start gap-2 font-medium text-warn">
                <PhClockCountdown :size="18" class="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{{ s.nama }}: belum ditutup (sejak {{ jamDari(s.sejak) }}<template v-if="s.sejak.slice(0, 10) < data.hari">, kemarin atau lebih lama</template>)</span>
              </li>
              <li v-for="s in data.shift.ditutup" :key="'t' + s.nama + s.tunai + s.selisih" class="flex items-start gap-2" :class="s.selisih === 0 ? '' : 'font-medium text-warn'">
                <PhCheckCircle v-if="s.selisih === 0" :size="18" class="mt-0.5 shrink-0" aria-hidden="true" />
                <PhWarningCircle v-else :size="18" class="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{{ s.nama }}: laci {{ s.selisih === 0 ? 'pas' : teksSelisih(s.selisih).replace(/^./, (h) => h.toLowerCase()) }}<template v-if="s.catatan"> ({{ s.catatan }})</template></span>
              </li>
            </ul>
            <RouterLink to="/shift" class="mt-3 inline-flex min-h-11 items-center text-sm font-bold text-blue">Lihat semua shift</RouterLink>
          </section>
        </div>

        <!-- Filter periode: satu baris di atas grafik, berlaku untuk tiga bagian di bawahnya -->
        <div class="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Periode">
          <span class="text-sm text-muted">Periode:</span>
          <button
            v-for="p in [7, 30]"
            :key="p"
            type="button"
            class="min-h-11 rounded-full px-4 text-sm font-medium"
            :class="periode === p ? 'bg-ink text-white' : 'bg-white text-ink shadow-kartu'"
            :aria-pressed="periode === p"
            @click="periode = p"
          >
            {{ p }} hari
          </button>
          <span class="text-sm text-muted">Untuk omzet, barang terlaris, dan jam ramai.</span>
        </div>

        <div v-if="!adaPenjualan" class="mt-3 rounded-kartu bg-white p-6 text-center shadow-kartu">
          <p class="font-judul text-lg font-bold">Belum ada penjualan</p>
          <p class="mt-1 text-muted">Grafik omzet, barang terlaris, dan jam ramai muncul setelah transaksi pertama.</p>
        </div>

        <div class="mt-3 grid gap-4 lg:grid-cols-12">
          <section v-if="adaPenjualan" class="rounded-kartu bg-white p-4 shadow-kartu lg:order-1 lg:col-span-8" aria-labelledby="judul-omzet">
            <h2 id="judul-omzet" class="font-judul text-lg font-bold">Omzet {{ periode }} hari terakhir <span class="text-sm font-normal text-muted">(Rp)</span></h2>
            <p v-if="omzetPeriode === 0" class="mt-2 text-muted">Belum ada penjualan dalam {{ periode }} hari terakhir.</p>
            <GrafikBatang
              v-else
              :data="dataOmzet"
              :judul="`Omzet ${periode} hari terakhir`"
              :ringkasan="ringkasOmzet"
              :format-sumbu="formatRingkas"
              nama-kategori="Hari"
              nama-nilai="Omzet"
            />
          </section>

          <section v-if="adaPenjualan" class="rounded-kartu bg-white p-4 shadow-kartu lg:order-2 lg:col-span-4" aria-labelledby="judul-terlaris">
            <h2 id="judul-terlaris" class="font-judul text-lg font-bold">Barang terlaris <span class="text-sm font-normal text-muted">({{ periode }} hari)</span></h2>
            <p v-if="!terlaris.length" class="mt-2 text-muted">Belum ada penjualan dalam {{ periode }} hari terakhir.</p>
            <ol v-else class="mt-3 flex flex-col gap-3">
              <li v-for="(b, i) in terlaris" :key="b.nama">
                <div class="flex items-baseline justify-between gap-3 text-sm">
                  <span class="min-w-0 truncate"><span class="angka text-muted">{{ i + 1 }}.</span> {{ b.nama }}</span>
                  <span class="angka shrink-0 font-bold">{{ b.jumlah }} terjual</span>
                </div>
                <div class="mt-1 h-1.5 rounded-full bg-paper"><div class="h-1.5 rounded-full bg-blue" :style="{ width: Math.max(4, Math.round((b.jumlah / terlarisMaks) * 100)) + '%' }"></div></div>
              </li>
            </ol>
          </section>

          <section class="rounded-kartu bg-white p-4 shadow-kartu lg:order-4 lg:col-span-4" aria-labelledby="judul-menipis">
            <h2 id="judul-menipis" class="font-judul text-lg font-bold">Stok menipis</h2>
            <p v-if="!data.menipis.length" class="mt-2 text-muted">Semua stok aman.</p>
            <ul v-else class="mt-3 flex flex-col gap-2">
              <li v-for="m in menipisTampil" :key="m.id" class="flex items-start justify-between gap-3 text-sm">
                <span class="min-w-0">
                  <span class="block truncate font-medium">{{ m.nama }}</span>
                  <span class="angka text-muted">Sisa {{ m.stok }} {{ m.satuan }}<template v-if="m.batas > 0"> · batas {{ m.batas }}</template></span>
                </span>
                <span v-if="m.status === 'habis'" class="inline-flex shrink-0 items-center gap-1 font-bold text-bad">
                  <PhWarningCircle :size="16" aria-hidden="true" />Habis
                </span>
                <span v-else class="inline-flex shrink-0 items-center gap-1 font-medium text-warn">
                  <span class="h-2 w-2 rounded-full bg-warn" aria-hidden="true"></span>Menipis
                </span>
              </li>
            </ul>
            <p v-if="menipisSisa > 0" class="mt-2 text-sm text-muted">dan {{ menipisSisa }} barang lainnya.</p>
            <RouterLink to="/barang" class="mt-3 inline-flex min-h-11 items-center text-sm font-bold text-blue">Kelola di Barang</RouterLink>
          </section>

          <section v-if="adaPenjualan" class="rounded-kartu bg-white p-4 shadow-kartu lg:order-3 lg:col-span-8" aria-labelledby="judul-jam">
            <h2 id="judul-jam" class="font-judul text-lg font-bold">Jam ramai <span class="text-sm font-normal text-muted">(transaksi per jam, {{ periode }} hari)</span></h2>
            <p v-if="!dataJam.length" class="mt-2 text-muted">Belum ada transaksi dalam {{ periode }} hari terakhir.</p>
            <GrafikBatang
              v-else
              :data="dataJam"
              :judul="`Jam ramai, ${periode} hari terakhir`"
              :ringkasan="ringkasanJam(hitungJam)"
              bulat
              awal="puncak"
              nama-kategori="Jam"
              nama-nilai="Transaksi"
            />
          </section>
        </div>
      </div>
    </div>
  </Kerangka>
</template>
