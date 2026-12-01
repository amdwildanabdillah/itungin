<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { PhArrowClockwise, PhCamera, PhMagnifyingGlass, PhMinus, PhPlus, PhShoppingCart } from '@phosphor-icons/vue'
import { useAuthStore } from '../stores/auth'
import { useKeranjangStore } from '../stores/keranjang'
import { useProdukStore } from '../stores/produk'
import { useQrisStore } from '../stores/qris'
import { useShiftStore } from '../stores/shift'
import { MAKS_BARIS, MAKS_JUMLAH, aturanStok, batasiJumlah } from '../lib/hitung'
import { daftarKategori, saring } from '../lib/barang'
import { cocokKode, mungkinKode } from '../lib/kode'
import { useKoneksiStore } from '../stores/koneksi'
import { formatRupiah } from '../lib/uang'
import { cegahKarakterBukanAngka, saringAngka, tempelAngkaKe } from '../lib/masukan'
import Kerangka from '../components/Kerangka.vue'
import KartuBarang from '../components/KartuBarang.vue'
import IsiKeranjang from '../components/IsiKeranjang.vue'
import BilahKeranjang from '../components/BilahKeranjang.vue'
import BayarDialog from '../components/BayarDialog.vue'
import LembarBawah from '../components/LembarBawah.vue'
import Tombol from '../components/Tombol.vue'
import KodeBelumDikenal from '../components/KodeBelumDikenal.vue'
import PemindaiKode from '../components/PemindaiKode.vue'

const auth = useAuthStore()
const router = useRouter()
const keranjang = useKeranjangStore()
const produk = useProdukStore()
const qris = useQrisStore()
const shift = useShiftStore()
const koneksi = useKoneksiStore()

const kata = ref('')
const kategori = ref('')
const lembarKeranjang = ref(false)
const bayar = ref(false)
const pengatur = ref(null) // { b, n }: barang yang jumlahnya diatur dengan menahan kartu
const konfirmasi = ref(null) // { b, n }: pemilik diminta menyetujui stok minus
const pesan = ref('')
const denyut = ref('')
const kodeTakDikenal = ref('') // kode yang diketik (scanner fisik) tapi belum terdaftar
const pemindai = ref(false) // lembar kamera terbuka

let pewaktuPesan
function tampilPesan(teks) {
  pesan.value = teks
  clearTimeout(pewaktuPesan)
  pewaktuPesan = setTimeout(() => (pesan.value = ''), 3500)
}
onBeforeUnmount(() => clearTimeout(pewaktuPesan))

onMounted(() => {
  produk.muat()
  shift.muat()
  if (!qris.sudahMuat) qris.muat() // di latar: pilihan QRIS di dialog Bayar sudah siap saat dibutuhkan
})

const kategoriAda = computed(() => daftarKategori(produk.barang))
const tampil = computed(() => saring(produk.barang, kata.value, kategori.value))
const adaKeranjang = computed(() => !keranjang.kosong)

// Satu-satunya tempat jumlah di keranjang diubah, supaya aturan stok selalu diterapkan.
function terapkanJumlah(b, jumlahBaru) {
  const n = batasiJumlah(jumlahBaru)
  const sebelum = keranjang.jumlahDari(b.id)
  if (n > sebelum) {
    if (sebelum === 0 && keranjang.penuh()) {
      tampilPesan(`Maksimal ${MAKS_BARIS} jenis barang dalam satu transaksi.`)
      return false
    }
    if (n >= MAKS_JUMLAH && jumlahBaru > MAKS_JUMLAH) tampilPesan(`Maksimal ${MAKS_JUMLAH} per barang.`)
    const a = aturanStok({ stok: b.stok, jumlahBaru: n, peran: auth.peran, izinMinus: keranjang.izinMinus })
    if (a === 'tolak') {
      tampilPesan(
        b.stok <= 0
          ? `${b.nama} habis. Hubungi pemilik.`
          : `Stok ${b.nama} tinggal ${b.stok}. Hubungi pemilik.`,
      )
      return false
    }
    if (a === 'tanya') {
      konfirmasi.value = { b, n }
      return false
    }
  }
  keranjang.atur(b, n)
  if (n > sebelum) {
    navigator.vibrate?.(15)
    denyut.value = b.id
    setTimeout(() => (denyut.value = ''), 200)
  }
  if (keranjang.kosong) lembarKeranjang.value = false
  return true
}

// Scanner fisik mengetik kode lalu Enter. Kode yang cocok persis masuk keranjang; kode asing ditawarkan untuk dikaitkan.
function enterCari() {
  const t = kata.value.trim()
  if (!t) return
  const b = cocokKode(produk.barang, t)
  if (b) {
    kata.value = ''
    terapkanJumlah(b, keranjang.jumlahDari(b.id) + 1)
    return
  }
  if (tampil.value.length || !mungkinKode(t)) return
  if (koneksi.luringSekarang()) return tampilPesan('Kode belum dikenal. Mengaitkan kode butuh internet, cari barangnya lewat nama.')
  kodeTakDikenal.value = t
}
function kodeTerkait(b) {
  const kode = kodeTakDikenal.value
  kodeTakDikenal.value = ''
  produk.terapkanKode(b.id, b.kode)
  kata.value = ''
  const baru = produk.cari(b.id)
  if (baru) terapkanJumlah(baru, keranjang.jumlahDari(b.id) + 1)
  tampilPesan(`Kode ${kode} dikaitkan ke ${b.nama}.`)
}

// Pemindai kamera: kode dikenal menambah satu ke keranjang (aturan stok sama dengan mengetuk), lembar tetap menyala.
function dikenalKamera(b) {
  const sebelum = keranjang.jumlahDari(b.id)
  if (terapkanJumlah(b, sebelum + 1) && keranjang.jumlahDari(b.id) > sebelum) tampilPesan(`+1 ${b.nama}`)
}
function terkaitKamera(b, kode) {
  produk.terapkanKode(b.id, b.kode)
  const baru = produk.cari(b.id)
  if (baru) terapkanJumlah(baru, keranjang.jumlahDari(b.id) + 1)
  tampilPesan(`Kode ${kode} dikaitkan ke ${b.nama}.`)
}
function barangBaru(kode) {
  kodeTakDikenal.value = ''
  pemindai.value = false
  router.push({ path: '/barang', query: { kode } })
}

function ubahDariKeranjang(id, jumlahBaru) {
  const b = produk.cari(id)
  if (b) terapkanJumlah(b, jumlahBaru)
  else keranjang.atur({ id }, jumlahBaru) // barang tidak ada lagi di daftar: hanya boleh dikurangi
}

function setujuiMinus() {
  const { b, n } = konfirmasi.value
  keranjang.izinMinus = true
  konfirmasi.value = null
  terapkanJumlah(b, n)
}

function bukaPengatur(b) {
  pengatur.value = { b, n: keranjang.jumlahDari(b.id) || 1 }
}
function simpanPengatur() {
  const { b, n } = pengatur.value
  pengatur.value = null
  terapkanJumlah(b, n)
}
function ubahPengatur(delta) {
  pengatur.value.n = batasiJumlah(pengatur.value.n + delta)
}
function ketikPengatur(e) {
  const bersih = saringAngka(e.target.value, 3)
  if (bersih !== e.target.value) e.target.value = bersih
  pengatur.value.n = batasiJumlah(parseInt(bersih, 10) || 0)
}
function tempelPengatur(e) {
  pengatur.value.n = batasiJumlah(parseInt(tempelAngkaKe(e, 3), 10) || 0)
}

function mulaiBayar() {
  if (keranjang.kosong) return
  if (shift.sudahMuat && !shift.aktif) {
    tampilPesan('Buka shift dulu sebelum menjual.')
    return
  }
  lembarKeranjang.value = false
  bayar.value = true
}
function tutupBayar() {
  bayar.value = false
}

const kerangka = Array.from({ length: 8 })
</script>

<template>
  <Kerangka>
    <div
      v-if="shift.sudahMuat && !shift.aktif"
      class="mb-4 flex flex-wrap items-center gap-3 rounded-kartu border border-warn bg-white p-4 shadow-kartu"
      role="status"
    >
      <p class="min-w-0 flex-1 font-medium text-warn">Belum ada shift. Buka shift dulu supaya bisa menjual.</p>
      <RouterLink to="/shift" class="inline-flex min-h-12 items-center rounded-tombol bg-blue px-5 font-bold text-white">Buka shift</RouterLink>
    </div>
    <p v-else-if="shift.aktif?.kemarin" class="mb-4 rounded-kartu border border-warn bg-white p-4 text-sm font-medium text-warn shadow-kartu" role="status">
      Shift ini dibuka kemarin dan belum ditutup. Tutup lewat menu Shift bila sudah selesai.
    </p>
    <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]" :class="adaKeranjang ? 'pb-20 lg:pb-0' : ''">
      <!-- Kiri: cari, kategori, kisi barang -->
      <section class="min-w-0">
        <div class="flex gap-2">
          <label class="relative min-w-0 flex-1">
            <span class="sr-only">Cari barang</span>
            <PhMagnifyingGlass :size="22" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              v-model="kata"
              type="search"
              placeholder="Cari barang atau pindai kode"
              autocomplete="off"
              class="h-12 w-full rounded-tombol border border-line bg-white pr-3 pl-11 text-base"
              @keydown.enter.prevent="enterCari"
            />
          </label>
          <button
            type="button"
            class="flex h-12 w-12 shrink-0 items-center justify-center rounded-tombol bg-white shadow-kartu"
            aria-label="Pindai kode dengan kamera"
            data-testid="buka-pindai"
            @click="pemindai = true"
          >
            <PhCamera :size="22" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="flex h-12 w-12 shrink-0 items-center justify-center rounded-tombol bg-white shadow-kartu disabled:opacity-50"
            aria-label="Perbarui daftar barang"
            :disabled="produk.memuat"
            @click="produk.muat()"
          >
            <PhArrowClockwise :size="22" :class="produk.memuat ? 'motion-safe:animate-spin' : ''" aria-hidden="true" />
          </button>
        </div>

        <div v-if="kategoriAda.length" class="mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Kategori">
          <button
            v-for="k in ['', ...kategoriAda]"
            :key="k || 'semua'"
            type="button"
            class="min-h-11 shrink-0 rounded-full px-4 text-sm font-medium"
            :class="kategori === k ? 'bg-ink text-white' : 'bg-white text-ink shadow-kartu'"
            :aria-pressed="kategori === k"
            @click="kategori = k"
          >
            {{ k || 'Semua' }}
          </button>
        </div>

        <p v-if="produk.galat && produk.sudahMuat" class="mt-3 rounded-tombol border border-warn bg-white p-3 text-sm text-warn" role="status">
          Daftar belum diperbarui: {{ produk.galat }}
        </p>

        <!-- Memuat -->
        <div v-if="!produk.sudahMuat && produk.memuat" class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4" aria-busy="true">
          <div v-for="(_, i) in kerangka" :key="i" class="min-h-[104px] rounded-kartu bg-line/60 motion-safe:animate-pulse"></div>
        </div>
        <!-- Galat awal -->
        <div v-else-if="!produk.sudahMuat" class="mt-4 rounded-kartu bg-white p-6 text-center shadow-kartu" role="alert">
          <p class="font-medium text-bad">{{ produk.galat || 'Daftar barang belum dimuat.' }}</p>
          <Tombol class="mt-3" @click="produk.muat()">Coba lagi</Tombol>
        </div>
        <!-- Kosong -->
        <div v-else-if="!produk.barang.length" class="mt-4 rounded-kartu bg-white p-6 text-center shadow-kartu">
          <p class="font-judul text-lg font-bold">Belum ada barang</p>
          <p class="mt-1 text-muted">Pemilik bisa menambahkannya di menu Barang.</p>
          <RouterLink v-if="auth.pemilik" to="/barang" class="mt-3 inline-flex min-h-[52px] items-center rounded-tombol bg-blue px-5 font-bold text-white">
            Buka Barang
          </RouterLink>
        </div>
        <p v-else-if="!tampil.length" class="mt-4 rounded-kartu bg-white p-6 text-center text-muted shadow-kartu">
          Tidak ada barang yang cocok.
        </p>
        <!-- Kisi barang -->
        <div v-else class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          <div v-for="b in tampil" :key="b.id" :class="denyut === b.id ? 'motion-safe:scale-95' : ''" class="transition-transform">
            <KartuBarang
              :barang="b"
              :jumlah="keranjang.jumlahDari(b.id)"
              @ketuk="terapkanJumlah(b, keranjang.jumlahDari(b.id) + 1)"
              @tahan="bukaPengatur(b)"
            />
          </div>
        </div>
      </section>

      <!-- Kanan (desktop): keranjang tetap -->
      <aside
        class="sticky top-20 hidden max-h-[calc(100dvh-6.5rem)] flex-col self-start rounded-kartu bg-white p-4 shadow-kartu lg:flex"
        aria-label="Keranjang"
      >
        <h2 class="flex items-center gap-2 font-judul text-lg font-bold">
          <PhShoppingCart :size="22" aria-hidden="true" />Keranjang
        </h2>
        <p v-if="keranjang.kosong" class="py-8 text-center text-muted">Ketuk barang untuk menambahkan.</p>
        <div v-else class="min-h-0 flex-1 overflow-y-auto"><IsiKeranjang @ubah="ubahDariKeranjang" /></div>
        <div class="mt-3 border-t border-line pt-3">
          <p class="flex items-baseline justify-between">
            <span class="text-muted">Total</span>
            <span class="angka font-judul text-2xl font-bold">{{ formatRupiah(keranjang.total) }}</span>
          </p>
          <Tombol class="mt-3 w-full" :disabled="keranjang.kosong" @click="mulaiBayar">Bayar</Tombol>
        </div>
      </aside>
    </div>

    <!-- Bilah keranjang (HP) -->
    <BilahKeranjang
      v-if="adaKeranjang"
      :jumlah="keranjang.jumlah"
      :total="keranjang.total"
      @buka="lembarKeranjang = true"
      @bayar="mulaiBayar"
    />

    <!-- Pesan singkat -->
    <p
      v-if="pesan"
      class="fixed top-16 left-1/2 z-50 w-[calc(100%-2rem)] max-w-[420px] -translate-x-1/2 rounded-tombol bg-ink px-4 py-3 text-center text-sm font-medium text-white shadow-kartu"
      role="status"
    >
      {{ pesan }}
    </p>

    <!-- Lembar keranjang (HP) -->
    <LembarBawah :buka="lembarKeranjang && adaKeranjang" judul="Keranjang" @tutup="lembarKeranjang = false">
      <IsiKeranjang @ubah="ubahDariKeranjang" />
      <template #kaki>
        <p class="mb-3 flex items-baseline justify-between">
          <span class="text-muted">Total</span>
          <span class="angka font-judul text-2xl font-bold">{{ formatRupiah(keranjang.total) }}</span>
        </p>
        <Tombol class="w-full" @click="mulaiBayar">Bayar</Tombol>
      </template>
    </LembarBawah>

    <KodeBelumDikenal :kode="kodeTakDikenal" :barang="produk.barang" @tutup="kodeTakDikenal = ''" @terkait="kodeTerkait" @baru="barangBaru(kodeTakDikenal)" />
    <PemindaiKode :buka="pemindai" :barang="produk.barang" @tutup="pemindai = false" @dikenal="dikenalKamera" @terkait="terkaitKamera" @baru="barangBaru" @info="tampilPesan" />

    <!-- Pengatur jumlah (tahan kartu) -->
    <LembarBawah :buka="!!pengatur" :judul="pengatur ? pengatur.b.nama : ''" @tutup="pengatur = null">
      <div v-if="pengatur" class="flex flex-col gap-4">
        <p class="angka text-muted">{{ formatRupiah(pengatur.b.harga_jual) }} · stok {{ pengatur.b.stok }}</p>
        <div class="flex items-center justify-center gap-3">
          <button type="button" class="flex h-14 w-14 items-center justify-center rounded-tombol bg-white shadow-kartu" aria-label="Kurangi" @click="ubahPengatur(-1)">
            <PhMinus :size="24" aria-hidden="true" />
          </button>
          <input
            :value="pengatur.n"
            inputmode="numeric"
            pattern="[0-9]*"
            maxlength="3"
            autocomplete="off"
            aria-label="Jumlah"
            class="angka h-14 w-24 rounded-tombol border border-line bg-white text-center text-2xl font-bold"
            @beforeinput="cegahKarakterBukanAngka"
            @paste="tempelPengatur"
            @input="ketikPengatur"
          />
          <button type="button" class="flex h-14 w-14 items-center justify-center rounded-tombol bg-white shadow-kartu" aria-label="Tambah" @click="ubahPengatur(1)">
            <PhPlus :size="24" aria-hidden="true" />
          </button>
        </div>
        <Tombol class="w-full" @click="simpanPengatur">
          {{ pengatur.n === 0 ? 'Hapus dari keranjang' : 'Atur jumlah' }}
        </Tombol>
      </div>
    </LembarBawah>

    <!-- Pemilik: setujui stok minus -->
    <LembarBawah :buka="!!konfirmasi" judul="Stok tidak cukup" @tutup="konfirmasi = null">
      <div v-if="konfirmasi" class="flex flex-col gap-4">
        <p>
          Stok <strong>{{ konfirmasi.b.nama }}</strong> tinggal {{ Math.max(konfirmasi.b.stok, 0) }}, sedangkan
          kamu ingin menjual {{ konfirmasi.n }}. Jika dilanjutkan, stok akan menjadi negatif.
        </p>
        <div class="flex flex-col gap-2">
          <Tombol @click="setujuiMinus">Lanjutkan</Tombol>
          <Tombol varian="kedua" @click="konfirmasi = null">Batal</Tombol>
        </div>
      </div>
    </LembarBawah>

    <BayarDialog :buka="bayar" @tutup="tutupBayar" />
  </Kerangka>
</template>
