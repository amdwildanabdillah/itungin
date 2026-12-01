import { onBeforeUnmount, ref } from 'vue'

// Pesan singkat yang hilang sendiri.
export function usePesan(lamaMs = 3500) {
  const pesan = ref('')
  let pewaktu
  function tampil(teks) {
    pesan.value = teks
    clearTimeout(pewaktu)
    pewaktu = setTimeout(() => (pesan.value = ''), lamaMs)
  }
  onBeforeUnmount(() => clearTimeout(pewaktu))
  return { pesan, tampil }
}
