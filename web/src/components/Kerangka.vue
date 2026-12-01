<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  PhCashRegister, PhChartBar, PhClockCountdown, PhDotsThree, PhGear, PhPackage, PhReceipt, PhSignOut, PhTruck,
} from '@phosphor-icons/vue'
import { useAntreanStore } from '../stores/antrean'
import { useAuthStore } from '../stores/auth'
import Konfirmasi from './Konfirmasi.vue'
import LembarBawah from './LembarBawah.vue'
import PitaDemo from './PitaDemo.vue'
import PitaStatus from './PitaStatus.vue'
import TurPemilik from './TurPemilik.vue'

const auth = useAuthStore()
const antrean = useAntreanStore()
const tanyaKeluar = ref(false)
const router = useRouter()
const nama = import.meta.env.VITE_NAMA_APLIKASI || 'Itungin'
const lainnya = ref(false)

// Navigasi bawah (HP): Kasir · Riwayat · Barang · Dashboard · Lainnya. Kasir hanya Kasir dan Riwayat.
const utama = computed(() =>
  [
    { ke: '/', label: 'Kasir', ikon: PhCashRegister, semua: true },
    { ke: '/riwayat', label: 'Riwayat', ikon: PhReceipt, semua: true },
    { ke: '/barang', label: 'Barang', ikon: PhPackage },
    { ke: '/dashboard', label: 'Dashboard', ikon: PhChartBar },
  ].filter((i) => i.semua || auth.pemilik),
)
const menuLain = computed(() => [
  { ke: '/shift', label: 'Shift', ikon: PhClockCountdown },
  ...(auth.pemilik
    ? [
        { ke: '/barang-masuk', label: 'Barang masuk', ikon: PhTruck },
        { ke: '/pengaturan', label: 'Pengaturan', ikon: PhGear },
      ]
    : []),
])

// Keluar menghapus sesi tetapi bukan antrean. Bila ada penjualan yang belum terkirim, kasir diperingatkan dulu.
function keluar() {
  lainnya.value = false
  if (antrean.ringkas.tertunda && !tanyaKeluar.value) {
    tanyaKeluar.value = true
    return
  }
  tanyaKeluar.value = false
  auth.keluar()
  router.replace('/masuk')
}

const kelasLink =
  'flex min-h-12 items-center gap-3 rounded-tombol px-3 text-base font-medium text-ink'
</script>

<template>
  <div class="min-h-dvh lg:pl-60">
    <!-- Bilah samping (desktop) -->
    <aside class="fixed inset-y-0 left-0 hidden w-60 flex-col gap-1 border-r border-line bg-white p-4 lg:flex">
      <p class="mb-4 truncate font-judul text-xl font-bold">{{ nama }}</p>
      <RouterLink
        v-for="i in [...utama, ...menuLain]"
        :key="i.ke"
        :to="i.ke"
        :class="kelasLink"
        active-class="!bg-blue !text-white"
      >
        <component :is="i.ikon" :size="24" aria-hidden="true" />{{ i.label }}
      </RouterLink>
      <button type="button" :class="kelasLink + ' mt-auto'" @click="keluar">
        <PhSignOut :size="24" aria-hidden="true" />Keluar
      </button>
    </aside>

    <header class="sticky top-0 z-10 flex items-center justify-between gap-3 bg-paper/95 px-4 py-3 backdrop-blur lg:px-6">
      <p class="truncate font-judul text-lg font-bold lg:hidden">{{ nama }}</p>
      <slot name="judul" />
      <span class="ml-auto shrink-0 rounded-full bg-white px-3 py-1 text-sm font-medium capitalize shadow-kartu">
        {{ auth.nama || auth.peran }}
      </span>
    </header>

    <TurPemilik />
    <PitaDemo />
    <PitaStatus />

    <main class="px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:px-6 lg:pb-6">
      <slot />
    </main>

    <!-- Navigasi bawah (HP) -->
    <nav
      aria-label="Menu utama"
      class="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <RouterLink
        v-for="i in utama"
        :key="i.ke"
        :to="i.ke"
        class="flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted"
        active-class="!text-blue"
      >
        <component :is="i.ikon" :size="26" aria-hidden="true" />
        <span class="truncate">{{ i.label }}</span>
      </RouterLink>
      <button
        type="button"
        class="flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted"
        @click="lainnya = true"
      >
        <PhDotsThree :size="26" aria-hidden="true" />
        <span>Lainnya</span>
      </button>
    </nav>

    <Konfirmasi
      :buka="tanyaKeluar"
      judul="Keluar sekarang?"
      :pesan="`Ada ${antrean.ringkas.tertunda} penjualan yang belum terkirim. Penjualan itu tetap aman di HP ini dan terkirim saat kamu masuk lagi, tetapi tidak masuk laporan sebelum itu.`"
      label-ya="Tetap keluar"
      @ya="keluar"
      @batal="tanyaKeluar = false"
    />

    <LembarBawah :buka="lainnya" judul="Lainnya" @tutup="lainnya = false">
      <div class="flex flex-col gap-2">
        <RouterLink v-for="i in menuLain" :key="i.ke" :to="i.ke" :class="kelasLink + ' bg-white'" @click="lainnya = false">
          <component :is="i.ikon" :size="24" aria-hidden="true" />{{ i.label }}
        </RouterLink>
        <button type="button" :class="kelasLink + ' bg-white'" @click="keluar">
          <PhSignOut :size="24" aria-hidden="true" />Keluar
        </button>
      </div>
    </LembarBawah>
  </div>
</template>
