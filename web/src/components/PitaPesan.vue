<script setup>
defineProps({ teks: String })
</script>

<template>
  <p
    v-if="teks"
    class="fixed top-16 left-1/2 z-50 w-[calc(100%-2rem)] max-w-[420px] -translate-x-1/2 rounded-tombol bg-ink px-4 py-3 text-center text-sm font-medium text-white shadow-kartu"
    role="status"
  >
    {{ teks }}
  </p>
</template>
