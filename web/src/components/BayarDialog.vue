<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { PhCheckCircle, PhWarning, PhWhatsappLogo } from '@phosphor-icons/vue'
import { panggil } from '../lib/api'
import { buatEntri } from '../lib/antrean'
import { persisten, siapkanGudang } from '../lib/gudang'
import { formatRupiah } from '../lib/uang'
import {
  hapusDigitUang, hitungKembalian, nilaiUang, pesanStokKurang, tambahDigitUang, tombolCepat,
} from '../lib/hitung'
import { normalisasiNomorWa, tautanWa, teksStruk } from '../lib/struk'
import { cegahKarakterBukanAngka, saringAngka, tempelAngkaKe } from '../lib/masukan'
import { tanggalJamDari } from '../lib/tanggal'
import { useAntreanStore } from '../stores/antrean'
import { useAuthStore } from '../stores/auth'
import { useKoneksiStore } from '../stores/koneksi'
import { useKeranjangStore } from '../stores/keranjang'
import { useProdukStore } from '../stores/produk'
import { useQrisStore } from '../stores/qris'
import { useShiftStore } from '../stores/shift'
import LembarBawah from './LembarBawah.vue'
import PapanAngka from './PapanAngka.vue'
import Tombol from './Tombol.vue'

const props = defineProps({ buka: Boolean })
const emit = defineEmits(['tutup'])

const auth = useAuthStore()
const router = useRouter()
const keranjang = useKeranjangStore()
const produk = useProdukStore()
const qris = useQrisStore()
const shift = useShiftStore()
const antrean = useAntreanStore()
const koneksi = useKoneksiStore()

const tahap = ref('isi') // isi | sukses
const metode = ref('tunai') // tunai | qris
const sibuk = ref(false)
const teks = ref('')
const galat = ref('')
const kurang = ref(null)
const bisaLanjut = ref(false)
const hasil = ref(null)
const idHasil = ref('') // id penjualan di antrean: nomor transaksi menyusul setelah terkirim
const perluShift = ref(false)
const nomorWa = ref('') // nomor pelanggan: hanya di layar ini, tidak dikirim ke server dan tidak disimpan
const namaUsaha = import.meta.env.VITE_NAMA_APLIKASI || 'Itungin'

const total = computed(() => keranjang.total)
const diterima = computed(() => nilaiUang(teks.value))
const selisih = computed(() => hitungKembalian(total.value, diterima.value))
// Tunai: uang cukup. QRIS: tidak ada uang yang dihitung; kasir menekan "Sudah masuk" setelah melihat uang masuk.
const cukup = computed(() => total.value > 0 && (metode.value === 'qris' || selisih.value >= 0))
const cepat = computed(() => tombolCepat(total.value))
const sedangOffline = computed(() => koneksi.luringSekarang())
// QRIS butuh server (tidak ada cara memeriksa pembayaran saat offline), jadi dinonaktifkan selama HP tidak tersambung.
const qrisBisa = computed(() => qris.ada && !sedangOffline.value)
// Nomor resmi dibuat server. Sebelum terkirim, layar menunjukkan "Menunggu sinkron".
const nomorTampil = computed(() => hasil.value?.transaksi.nomor || antrean.nomorSelesai[idHasil.value] || '')
const entriHasil = computed(() => (idHasil.value ? antrean.cari(idHasil.value) : null))

watch(
  () => props.buka,
  (b) => {
    if (b) {
      tahap.value = 'isi'
      metode.value = 'tunai'
      teks.value = ''
      galat.value = ''
      kurang.value = null
      hasil.value = null
      idHasil.value = ''
      perluShift.value = false
      nomorWa.value = ''
    }
  },
)

// Nomor WA pelanggan: hanya angka (mengetik maupun menempel), maksimal 15 digit.
const MAKS_NOMOR_WA = 15
function ketikWa(e) {
  nomorWa.value = saringAngka(e.target.value, MAKS_NOMOR_WA)
  if (e.target.value !== nomorWa.value) e.target.value = nomorWa.value
}
function tempelWa(e) {
  nomorWa.value = tempelAngkaKe(e, MAKS_NOMOR_WA)
}

function ubahMetode(m) {
  if (sibuk.value || m === metode.value) return
  metode.value = m
  galat.value = ''
  kurang.value = null
}

function digit(d) {
  teks.value = tambahDigitUang(teks.value, d)
}
function hapus() {
  teks.value = hapusDigitUang(teks.value)
}

async function simpan() {
  if (sibuk.value || !cukup.value || tahap.value !== 'isi') return
  sibuk.value = true
  galat.value = ''
  kurang.value = null
  // Id yang sama dipakai ulang selama isi keranjang sama: "Coba lagi" tidak bisa menyimpan dua kali.
  const idTrx = keranjang.idUntukBayar()
  if (await simpanKeAntrean(idTrx)) return
  // Jalur langsung (tanpa antrean): penyimpanan lokal tidak tersedia, atau shift belum diketahui. Server yang menilai.
  const r = await panggil(
    'buatTransaksi',
    {
      id: idTrx,
      item: keranjang.daftar.map((b) => ({ id_barang: b.id, jumlah: b.jumlah })),
      metode: metode.value,
      ...(metode.value === 'tunai' ? { diterima: diterima.value } : {}),
      izinStokMinus: keranjang.izinMinus,
    },
    auth.token,
  )
  sibuk.value = false

  if (auth.sesiHabis(r)) {
    emit('tutup')
    return
  }
  if (r.ok) {
    hasil.value = r.data
    if (r.data.ulang) produk.muat() // jawaban ulang tidak membawa stok terbaru
    else produk.terapkanStok(r.data.stok)
    keranjang.selesai()
    tahap.value = 'sukses'
    return
  }
  if (r.data?.kurang) {
    kurang.value = r.data.kurang
    bisaLanjut.value = !!r.data.bisaLanjut
    produk.terapkanStokKurang(r.data.kurang)
    galat.value = 'Stok tidak cukup'
    return
  }
  if (r.data?.perluShift) {
    perluShift.value = true
    galat.value = 'Belum ada shift terbuka. Buka shift dulu; keranjangmu tetap tersimpan.'
    return
  }
  galat.value = r.galat || 'Gagal menyimpan. Coba lagi.'
}

// Penjualan ditulis ke antrean di HP lebih dulu, layar langsung sukses, pengiriman jalan di latar belakang.
// Mengembalikan true bila sudah ditangani (sukses atau galat sudah ditampilkan), false bila harus lewat jalur langsung.
async function simpanKeAntrean(idTrx) {
  await siapkanGudang()
  if (!persisten || !shift.aktif?.id) return false
  const entri = buatEntri({
    id: idTrx,
    akun: { id: auth.id, nama: auth.nama },
    shiftId: shift.aktif.id,
    metode: metode.value,
    item: keranjang.daftar,
    diterima: diterima.value,
    izinStokMinus: keranjang.izinMinus,
    luring: koneksi.luringSekarang(),
  })
  // Kasir ditahan melebihi stok di layar; hanya pemilik (izinMinus) yang boleh melanjutkan.
  const habis = entri.item
    .map((b) => ({ b, stok: produk.cari(b.id_barang)?.stok }))
    .filter((x) => x.stok !== undefined && x.b.jumlah > x.stok)
  if (habis.length && !keranjang.izinMinus) {
    kurang.value = habis.map((x) => ({ id_barang: x.b.id_barang, nama: x.b.nama, stok: x.stok, jumlah: x.b.jumlah }))
    bisaLanjut.value = auth.pemilik
    galat.value = 'Stok tidak cukup'
    sibuk.value = false
    return true
  }
  try {
    await antrean.tambah(entri)
  } catch {
    return false
  }
  hasil.value = {
    transaksi: { nomor: '', waktu: entri.waktu, metode: entri.metode, total: entri.total, diterima: entri.diterima, kembalian: entri.kembalian },
    item: entri.item.map((b) => ({ id_barang: b.id_barang, nama_barang: b.nama, jumlah: b.jumlah, harga_jual: b.harga_jual, subtotal: b.harga_jual * b.jumlah })),
  }
  idHasil.value = idTrx
  keranjang.selesai()
  sibuk.value = false
  tahap.value = 'sukses'
  return true
}

function keShift() {
  emit('tutup')
  router.push('/shift')
}

function lanjutkanStokMinus() {
  keranjang.izinMinus = true
  simpan()
}

function kirimStruk() {
  const url = tautanWa(normalisasiNomorWa(nomorWa.value), teksStruk(namaUsaha, hasil.value))
  window.open(url, '_blank', 'noopener')
}

function tutup() {
  emit('tutup')
}
</script>

<template>
  <LembarBawah
    :buka="buka"
    :judul="tahap === 'sukses' ? 'Transaksi tersimpan' : 'Bayar'"
    penuh
    :kunci="sibuk"
    @tutup="tutup"
  >
    <!-- Isi: total, uang diterima, kembalian -->
    <div v-if="tahap === 'isi'" class="flex flex-col gap-4">
      <div>
        <p class="text-sm text-muted">Total belanja</p>
        <p class="angka font-judul text-[2.5rem] leading-none font-bold">{{ formatRupiah(total) }}</p>
      </div>

      <!-- Metode bayar: QRIS hanya muncul bila pemilik sudah mengunggah QR -->
      <div v-if="qris.ada" class="grid grid-cols-2 gap-2" role="group" aria-label="Metode bayar">
        <button
          v-for="m in [['tunai', 'Tunai'], ['qris', 'QRIS']]"
          :key="m[0]"
          type="button"
          class="min-h-12 rounded-tombol px-4 font-bold"
          :class="metode === m[0] ? 'bg-ink text-white' : 'bg-white text-ink shadow-kartu'"
          :aria-pressed="metode === m[0]"
          :disabled="sibuk || (m[0] === 'qris' && !qrisBisa)"
          @click="ubahMetode(m[0])"
        >
          {{ m[1] }}
        </button>
      </div>

      <p v-if="qris.ada && sedangOffline" class="-mt-2 text-sm text-muted">QRIS tidak tersedia saat HP offline. Pakai tunai.</p>

      <template v-if="metode === 'tunai'">
        <div>
          <p class="text-sm text-muted">Uang diterima</p>
          <p class="angka mt-1 min-h-14 rounded-tombol bg-white px-4 py-3 text-2xl font-bold shadow-kartu" aria-live="polite">
            {{ formatRupiah(diterima) }}
          </p>
          <div class="mt-2 grid grid-cols-3 gap-2">
            <button
              v-for="c in cepat"
              :key="c.id"
              type="button"
              class="angka min-h-12 rounded-tombol border border-ink bg-white px-1 text-sm font-bold disabled:border-line disabled:text-muted disabled:opacity-60"
              :disabled="!c.aktif || sibuk"
              @click="teks = String(c.nilai)"
            >
              {{ c.pas ? 'Uang pas' : formatRupiah(c.nilai) }}
            </button>
          </div>
        </div>

        <div
          class="rounded-tombol px-4 py-3"
          :class="cukup ? 'bg-lime text-ink' : 'bg-white text-warn shadow-kartu'"
          role="status"
        >
          <p class="text-sm font-medium">{{ cukup ? 'Kembalian' : 'Uang kurang' }}</p>
          <p class="angka text-3xl font-bold">
            {{ formatRupiah(cukup ? selisih : diterima === 0 ? total : -selisih) }}
          </p>
        </div>
      </template>

      <!-- QRIS: tampilkan QR, kasir menekan "Sudah masuk" setelah melihat uang masuk. Sistem tidak memverifikasi pembayaran. -->
      <div v-else class="flex flex-col items-center gap-3 rounded-kartu bg-white p-4 text-center shadow-kartu">
        <img
          :src="qris.gambar"
          alt="Kode QRIS untuk pembayaran"
          class="aspect-square w-full max-w-[300px] rounded-tombol bg-white object-contain"
        />
        <p class="text-sm text-muted">
          Minta pelanggan memindai dan mengetik nominal yang sama dengan total di atas. Tekan <strong>Sudah masuk</strong> hanya
          setelah uangnya terlihat masuk di aplikasi pembayaran.
        </p>
        <p v-if="qris.diperbarui" class="text-xs text-muted">QRIS diperbarui {{ tanggalJamDari(qris.diperbarui) }}</p>
      </div>

      <div v-if="galat" class="rounded-tombol border border-bad bg-white p-3 text-bad" role="alert">
        <p class="flex items-start gap-2 font-medium">
          <PhWarning :size="22" class="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{{ galat }}</span>
        </p>
        <p v-if="kurang" class="mt-1 text-sm">{{ pesanStokKurang(kurang) }}</p>
        <p v-if="kurang && !bisaLanjut" class="mt-1 text-sm">Kurangi jumlahnya atau hubungi pemilik.</p>
      </div>

      <PapanAngka v-if="metode === 'tunai'" :nonaktif="sibuk" tangkap-enter @digit="digit" @hapus="hapus" @enter="simpan" />
    </div>

    <!-- Sukses: nomor, kembalian, rincian -->
    <div v-else class="flex flex-col gap-4">
      <div class="flex flex-col items-center gap-2 rounded-kartu bg-white p-5 text-center shadow-kartu">
        <span class="flex h-14 w-14 items-center justify-center rounded-full bg-lime">
          <PhCheckCircle :size="34" weight="fill" aria-hidden="true" />
        </span>
        <p v-if="nomorTampil" class="font-medium">{{ nomorTampil }}</p>
        <p v-else-if="entriHasil?.status === 'ditolak'" class="font-medium text-bad">Ditolak server. Lihat di panel antrean.</p>
        <p v-else class="font-medium text-muted">Menunggu sinkron…</p>
        <template v-if="hasil.transaksi.metode === 'qris'">
          <p class="text-sm text-muted">Dibayar lewat</p>
          <p class="font-judul text-4xl font-bold">QRIS</p>
        </template>
        <template v-else>
          <p class="text-sm text-muted">Kembalian</p>
          <p class="angka font-judul text-4xl font-bold">{{ formatRupiah(hasil.transaksi.kembalian) }}</p>
        </template>
      </div>
      <ul class="rounded-kartu bg-white p-4 text-sm shadow-kartu">
        <li v-for="i in hasil.item" :key="i.id_barang" class="flex justify-between gap-3 py-1">
          <span class="min-w-0 break-words">{{ i.nama_barang }} × {{ i.jumlah }}</span>
          <span class="angka shrink-0">{{ formatRupiah(i.subtotal) }}</span>
        </li>
        <li class="angka mt-2 flex justify-between border-t border-line pt-2 font-bold">
          <span>Total</span><span>{{ formatRupiah(hasil.transaksi.total) }}</span>
        </li>
        <li v-if="hasil.transaksi.metode !== 'qris'" class="angka flex justify-between pt-1 text-muted">
          <span>Diterima</span><span>{{ formatRupiah(hasil.transaksi.diterima) }}</span>
        </li>
      </ul>
      <div>
        <label for="nomor-wa" class="text-sm text-muted">Nomor WhatsApp pelanggan (boleh dikosongkan)</label>
        <input
          id="nomor-wa"
          :value="nomorWa"
          type="tel"
          inputmode="tel"
          pattern="[0-9]*"
          :maxlength="MAKS_NOMOR_WA"
          autocomplete="off"
          placeholder="0812…"
          @beforeinput="cegahKarakterBukanAngka"
          @paste="tempelWa"
          @input="ketikWa"
          class="mt-1 h-12 w-full rounded-tombol border border-line bg-white px-3 text-base"
        />
        <p class="mt-1 text-xs text-muted">Kosong: WhatsApp akan meminta kamu memilih kontak.</p>
      </div>
    </div>

    <template #kaki>
      <div v-if="tahap === 'isi'" class="flex flex-col gap-2">
        <Tombol v-if="kurang && bisaLanjut" varian="kedua" :disabled="sibuk" @click="lanjutkanStokMinus">
          Lanjutkan, stok jadi minus
        </Tombol>
        <Tombol v-if="perluShift" class="w-full" @click="keShift">Buka shift</Tombol>
        <Tombol v-else class="w-full" :disabled="!cukup || sibuk" @click="simpan">
          {{ sibuk ? 'Menyimpan…' : galat && !kurang ? 'Coba lagi' : metode === 'qris' ? 'Sudah masuk' : 'Simpan transaksi' }}
        </Tombol>
      </div>
      <div v-else class="flex flex-col gap-2">
        <Tombol class="flex w-full items-center justify-center gap-2" varian="kedua" @click="kirimStruk">
          <PhWhatsappLogo :size="22" aria-hidden="true" />Kirim struk ke WA
        </Tombol>
        <Tombol class="w-full" @click="tutup">Transaksi baru</Tombol>
      </div>
    </template>
  </LembarBawah>
</template>
