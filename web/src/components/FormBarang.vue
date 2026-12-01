<script setup>
import { computed, ref } from 'vue'
import { PhWarning } from '@phosphor-icons/vue'
import { useAuthStore } from '../stores/auth'
import { BATAS, formDari, formKosong, keData, validasiBarang } from '../lib/barangForm'
import KolomForm from './KolomForm.vue'
import KolomKode from './KolomKode.vue'
import Konfirmasi from './Konfirmasi.vue'
import Tombol from './Tombol.vue'

// barang = null: tambah baru. Selain itu: ubah barang itu. Induk memberi `key` agar formulir diset ulang.
const props = defineProps({ barang: Object, kategori: { type: Array, default: () => [] }, kodeAwal: { type: Array, default: () => [] } })
const emit = defineEmits(['tersimpan', 'muatUlang', 'koreksi', 'kodeBerubah'])

const auth = useAuthStore()
const baru = !props.barang
const idBarang = props.barang?.id ?? crypto.randomUUID() // dipakai ulang saat "Coba lagi"
const form = ref(props.barang ? formDari(props.barang) : formKosong())
const galat = ref({})
const galatServer = ref('')
const konflik = ref(false)
const sibuk = ref(false)
const tanyaNonaktif = ref(false)
// Kode: barang baru memegang daftar lokal yang ikut terkirim saat disimpan. Barang lama: tiap kode langsung ke server
// (kaitkanKode / lepasKode), supaya tidak menimpa kode yang sedang dikaitkan kasir.
const kodeLokal = ref(props.barang ? [] : [...props.kodeAwal]) // barang baru dari pemindai membawa kode yang baru dipindai
const galatKode = ref('')
const sibukKode = ref(false)
const daftarKode = computed(() => (baru ? kodeLokal.value : props.barang.kode || []))

async function tambahKode(k) {
  galatKode.value = ''
  if (baru) return kodeLokal.value.push(k)
  sibukKode.value = true
  const r = await auth.kirim('kaitkanKode', { id_barang: props.barang.id, kode: k })
  sibukKode.value = false
  if (r.ok) emit('kodeBerubah', r.data.barang)
  else galatKode.value = r.galat || 'Gagal menyimpan kode. Coba lagi.'
}
async function lepasKode(k) {
  galatKode.value = ''
  if (baru) {
    kodeLokal.value = kodeLokal.value.filter((x) => x !== k)
    return
  }
  sibukKode.value = true
  const r = await auth.kirim('lepasKode', { id_barang: props.barang.id, kode: k })
  sibukKode.value = false
  if (r.ok) emit('kodeBerubah', r.data.barang)
  else galatKode.value = r.galat || 'Gagal melepas kode. Coba lagi.'
}

const aktif = computed(() => (baru ? true : props.barang.aktif))
// Pengingat kecil saat harga modal dikosongkan di formulir Tambah barang.
const catatanModal = computed(() =>
  baru && form.value.harga_modal.trim() === '' ? 'Boleh dikosongkan. Dianggap Rp0, jadi untung belum akurat.' : '',
)

async function kirim(payload) {
  sibuk.value = true
  galatServer.value = ''
  konflik.value = false
  const r = await auth.kirim('simpanBarang', payload)
  sibuk.value = false
  if (r.ok) {
    emit('tersimpan', r.data.barang, baru)
    return true
  }
  galatServer.value = r.galat || 'Gagal menyimpan. Coba lagi.'
  konflik.value = r.data?.stokSekarang !== undefined
  return false
}

async function simpan() {
  if (sibuk.value) return
  galat.value = validasiBarang(form.value, baru)
  if (Object.keys(galat.value).length) return
  const data = keData({ id: idBarang, form: form.value, aktif: aktif.value, stokLama: baru ? undefined : props.barang.stok, baru })
  if (baru && kodeLokal.value.length) data.kode = kodeLokal.value
  await kirim(data)
}

// Ubah status aktif memakai nilai tersimpan, bukan isian yang belum disimpan.
async function ubahStatus(nilai) {
  tanyaNonaktif.value = false
  const b = props.barang
  await kirim(keData({ id: b.id, form: formDari(b), aktif: nilai, stokLama: b.stok }))
}
</script>

<template>
  <form class="flex flex-col gap-4" novalidate @submit.prevent="simpan">
    <p v-if="!baru && !barang.aktif" class="rounded-tombol bg-white p-3 text-sm font-medium text-warn shadow-kartu">
      Barang nonaktif: tidak muncul di Kasir, riwayatnya tetap ada.
    </p>
    <KolomForm v-model="form.nama" label="Nama barang" :maxlength="BATAS.nama" :galat="galat.nama" />
    <div class="grid grid-cols-2 gap-3">
      <KolomForm v-model="form.satuan" label="Satuan" placeholder="pcs" :maxlength="BATAS.satuan" :galat="galat.satuan" />
      <KolomForm v-model="form.kategori" label="Kategori" :daftar="kategori" :maxlength="BATAS.kategori" :galat="galat.kategori" />
    </div>
    <KolomForm v-model="form.harga_jual" label="Harga jual" uang :galat="galat.harga_jual" />
    <KolomForm v-model="form.harga_modal" label="Harga modal" uang :bantuan="catatanModal" :galat="galat.harga_modal" />
    <KolomForm v-if="baru" v-model="form.stok" label="Stok awal" angka :maxlength="10" :galat="galat.stok" />
    <!-- Barang yang sudah ada: stok hanya terbaca di sini. Menambah lewat "+ Stok", memperbaiki lewat "Koreksi stok" (alasan wajib). -->
    <div v-else class="flex items-center justify-between gap-3 rounded-tombol bg-paper p-3" data-testid="stok-terbaca">
      <p class="angka text-sm"><span class="text-muted">Stok</span> <span class="font-bold">{{ barang.stok }} {{ barang.satuan }}</span></p>
      <button type="button" class="min-h-11 shrink-0 rounded-tombol px-3 text-sm font-bold text-blue" @click="emit('koreksi', barang)">Koreksi stok</button>
    </div>
    <KolomForm
      v-model="form.batas_minimum"
      label="Batas minimum stok"
      angka
      :maxlength="7"
      bantuan="Barang ditandai menipis saat stoknya sama dengan atau di bawah angka ini. Isi 0 bila tidak perlu peringatan email."
      :galat="galat.batas_minimum"
    />

    <KolomKode :daftar="daftarKode" :sibuk="sibuk || sibukKode" :galat="galatKode" @tambah="tambahKode" @lepas="lepasKode" />

    <div v-if="galatServer" class="rounded-tombol border border-bad bg-white p-3 text-bad" role="alert">
      <p class="flex items-start gap-2 font-medium">
        <PhWarning :size="22" class="mt-0.5 shrink-0" aria-hidden="true" />{{ galatServer }}
      </p>
      <Tombol v-if="konflik" varian="kedua" class="mt-2" type="button" @click="emit('muatUlang')">Muat ulang</Tombol>
    </div>

    <Tombol type="submit" :disabled="sibuk">{{ sibuk ? 'Menyimpan…' : baru ? 'Tambah barang' : 'Simpan perubahan' }}</Tombol>
    <template v-if="!baru">
      <Tombol v-if="barang.aktif" type="button" varian="kedua" :disabled="sibuk" @click="tanyaNonaktif = true">Nonaktifkan barang</Tombol>
      <Tombol v-else type="button" varian="kedua" :disabled="sibuk" @click="ubahStatus(true)">Aktifkan kembali</Tombol>
    </template>

    <Konfirmasi
      :buka="tanyaNonaktif"
      judul="Nonaktifkan barang?"
      :pesan="`${barang?.nama} tidak akan muncul di Kasir. Riwayat penjualannya tetap ada dan barang bisa diaktifkan kembali.`"
      label-ya="Nonaktifkan"
      bahaya
      :sibuk="sibuk"
      @ya="ubahStatus(false)"
      @batal="tanyaNonaktif = false"
    />
  </form>
</template>
