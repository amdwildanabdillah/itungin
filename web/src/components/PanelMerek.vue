<script setup>
import { PhCheckCircle } from '@phosphor-icons/vue'
import KakiVersi from './KakiVersi.vue'

// Panel merek untuk layar lebar (1024 px ke atas), di kiri Masuk dan Setup. Disembunyikan di layar kecil.
const poin = ['Jualan tetap jalan walau sinyal putus', 'Datamu di Google Sheet milikmu sendiri', 'Laporan harian dan peringatan stok ke email']
</script>

<template>
  <aside class="hidden h-dvh flex-col justify-between gap-4 overflow-hidden bg-blue p-12 text-white lg:flex [@media(max-height:760px)]:p-8" aria-label="Tentang Itungin" data-testid="panel-merek">
    <div class="flex items-center gap-3">
      <img src="/icons/logo.svg" alt="" width="48" height="48" class="h-12 w-12 rounded-[12px]" />
      <span class="font-judul text-2xl font-bold">Itungin</span>
    </div>

    <div class="flex flex-col gap-6 [@media(max-height:760px)]:gap-4">
      <h2 class="font-judul text-4xl leading-tight font-bold text-balance xl:text-5xl [@media(max-height:760px)]:text-3xl xl:[@media(max-height:760px)]:text-4xl">Kasir dan stok, beres di Google Sheet-mu</h2>
      <ul class="flex flex-col gap-3 text-lg">
        <li v-for="p in poin" :key="p" class="flex items-start gap-3"><PhCheckCircle :size="26" weight="fill" class="mt-0.5 shrink-0 text-lime" aria-hidden="true" />{{ p }}</li>
      </ul>
      <!-- Ilustrasi datar buatan sendiri: struk dan koin lime. -->
      <svg viewBox="0 0 320 180" class="mt-2 w-full max-w-[360px] [@media(max-height:760px)]:hidden" role="img" aria-label="Struk belanja dan koin" data-testid="ilustrasi-merek">
        <rect x="40" y="170" width="240" height="6" rx="3" fill="#000" opacity="0.12" />
        <path d="M70 14 H190 V160 L178 150 L166 160 L154 150 L142 160 L130 150 L118 160 L106 150 L94 160 L82 150 L70 160 Z" fill="#fff" />
        <rect x="88" y="44" width="70" height="8" rx="4" fill="#c9d3ff" />
        <rect x="88" y="64" width="50" height="8" rx="4" fill="#c9d3ff" />
        <rect x="88" y="84" width="62" height="8" rx="4" fill="#c9d3ff" />
        <rect x="88" y="112" width="78" height="10" rx="5" fill="#2f5bff" />
        <circle cx="236" cy="104" r="52" fill="#c6ff3d" />
        <circle cx="236" cy="104" r="38" fill="none" stroke="#070a12" stroke-width="5" opacity="0.85" />
        <path d="M222 106 L232 116 L252 92" fill="none" stroke="#070a12" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="270" cy="38" r="10" fill="#c6ff3d" opacity="0.7" />
        <circle cx="52" cy="40" r="6" fill="#fff" opacity="0.6" />
      </svg>
    </div>

    <KakiVersi class="!text-left !text-white/80" />
  </aside>
</template>
