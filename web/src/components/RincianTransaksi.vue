<script setup>
import { PhCheckCircle, PhXCircle } from '@phosphor-icons/vue'
import { formatRupiah } from '../lib/uang'
import { tanggalJamDari } from '../lib/tanggal'
import Tombol from './Tombol.vue'

defineProps({ transaksi: { type: Object, required: true }, bisaBatal: Boolean })
const emit = defineEmits(['batalkan'])
</script>

<template>
  <div class="flex flex-col gap-4">
    <div>
      <p class="font-medium" :class="transaksi.status === 'batal' ? 'line-through' : ''">{{ transaksi.nomor }}</p>
      <p class="text-sm text-muted">{{ tanggalJamDari(transaksi.waktu) }} · {{ transaksi.kasir }} · {{ transaksi.metode === 'qris' ? 'QRIS' : 'Tunai' }}</p>
      <p
        class="mt-1 inline-flex items-center gap-1 text-sm font-bold"
        :class="transaksi.status === 'batal' ? 'text-bad' : 'text-ink'"
      >
        <PhXCircle v-if="transaksi.status === 'batal'" :size="18" aria-hidden="true" />
        <PhCheckCircle v-else :size="18" aria-hidden="true" />
        {{ transaksi.status === 'batal' ? 'Batal' : 'Selesai' }}
      </p>
      <p v-if="transaksi.status === 'batal' && transaksi.catatan_batal" class="mt-1 text-sm text-muted">
        Catatan: {{ transaksi.catatan_batal }}
      </p>
    </div>
    <ul class="rounded-kartu bg-white p-4 text-sm shadow-kartu" :class="transaksi.status === 'batal' ? 'text-muted' : ''">
      <li v-for="i in transaksi.item" :key="i.id_barang" class="flex justify-between gap-3 py-1">
        <span class="min-w-0 break-words">{{ i.nama_barang }} × {{ i.jumlah }}</span>
        <span class="angka shrink-0">{{ formatRupiah(i.subtotal) }}</span>
      </li>
      <li class="angka mt-2 flex justify-between border-t border-line pt-2 font-bold">
        <span>Total</span><span>{{ formatRupiah(transaksi.total) }}</span>
      </li>
      <template v-if="transaksi.metode === 'qris'">
        <li class="flex justify-between pt-1"><span>Dibayar lewat</span><span>QRIS</span></li>
      </template>
      <template v-else>
        <li class="angka flex justify-between pt-1"><span>Diterima</span><span>{{ formatRupiah(transaksi.diterima) }}</span></li>
        <li class="angka flex justify-between pt-1"><span>Kembalian</span><span>{{ formatRupiah(transaksi.kembalian) }}</span></li>
      </template>
    </ul>
    <Tombol v-if="bisaBatal && transaksi.status === 'selesai'" varian="bahaya" @click="emit('batalkan')">Batalkan transaksi</Tombol>
  </div>
</template>
