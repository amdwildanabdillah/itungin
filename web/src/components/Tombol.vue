<script setup>
defineProps({
  varian: { type: String, default: 'utama' }, // utama | kedua | bahaya
  type: { type: String, default: 'button' },
})
const kelas = {
  utama: 'bg-blue text-white',
  kedua: 'bg-white text-ink border border-ink',
  bahaya: 'bg-bad text-white',
}
</script>

<template>
  <button
    :type="type"
    class="min-h-[52px] rounded-tombol px-5 text-base font-bold disabled:opacity-50"
    :class="kelas[varian]"
  >
    <slot />
  </button>
</template>
