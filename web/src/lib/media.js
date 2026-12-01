import { onBeforeUnmount, ref } from 'vue'

// true selama lebar layar memenuhi query (misalnya '(min-width: 1024px)').
export function useMedia(query) {
  const m = window.matchMedia(query)
  const cocok = ref(m.matches)
  const ubah = (e) => (cocok.value = e.matches)
  m.addEventListener('change', ubah)
  onBeforeUnmount(() => m.removeEventListener('change', ubah))
  return cocok
}
