import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { registerSW } from 'virtual:pwa-register'
import './style.css'
import App from './App.vue'
import router from './router'
import { mulaiLatar } from './lib/latar'
import { useAntreanStore } from './stores/antrean'
import { useKoneksiStore } from './stores/koneksi'
import { usePwaStore } from './stores/pwa'

const pinia = createPinia()
const app = createApp(App).use(pinia).use(router)

const pwa = usePwaStore(pinia)
const koneksi = useKoneksiStore(pinia)
koneksi.mulai()
pwa.mulai()

// Galat tak terduga: tampilkan pita galat, jangan layar putih. Isi galat tidak dicatat (bisa memuat data pelanggan).
app.config.errorHandler = () => pwa.tandaiGalatMuat()
// Berkas halaman gagal diunduh (misalnya versi lama sudah diganti saat offline): minta muat ulang.
router.onError(() => pwa.tandaiGalatMuat())

pwa.daftar(
  registerSW({
    onNeedRefresh: () => pwa.tandaiPerluMuatUlang(),
  }),
)

app.mount('#app')
useAntreanStore(pinia).muat()
mulaiLatar()
