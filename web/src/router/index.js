import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'

// Penjaga rute hanya untuk kenyamanan layar. Pagar sebenarnya ada di server (Apps Script).
const SEMUA = ['kasir', 'pemilik']
const PEMILIK = ['pemilik']

const routes = [
  { path: '/masuk', name: 'masuk', component: () => import('../pages/Masuk.vue'), meta: { publik: true } },
  { path: '/setup', name: 'setup', component: () => import('../pages/Setup.vue'), meta: { publik: true } },
  { path: '/', name: 'kasir', component: () => import('../pages/Kasir.vue'), meta: { peran: SEMUA, judul: 'Kasir' } },
  { path: '/riwayat', name: 'riwayat', component: () => import('../pages/Riwayat.vue'), meta: { peran: SEMUA, judul: 'Riwayat' } },
  { path: '/barang', name: 'barang', component: () => import('../pages/Barang.vue'), meta: { peran: PEMILIK, judul: 'Barang' } },
  { path: '/barang/impor', name: 'barang-impor', component: () => import('../pages/ImporBarang.vue'), meta: { peran: PEMILIK, judul: 'Impor barang' } },
  { path: '/barang/label', name: 'barang-label', component: () => import('../pages/LabelBarang.vue'), meta: { peran: PEMILIK, judul: 'Cetak label' } },
  { path: '/barang-masuk', name: 'barang-masuk', component: () => import('../pages/BarangMasuk.vue'), meta: { peran: PEMILIK, judul: 'Barang masuk' } },
  { path: '/dashboard', name: 'dashboard', component: () => import('../pages/Dashboard.vue'), meta: { peran: PEMILIK, judul: 'Dashboard' } },
  { path: '/shift', name: 'shift', component: () => import('../pages/Shift.vue'), meta: { peran: SEMUA, judul: 'Shift' } },
  { path: '/pengaturan', name: 'pengaturan', component: () => import('../pages/Pengaturan.vue'), meta: { peran: PEMILIK, judul: 'Pengaturan' } },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

const router = createRouter({ history: createWebHistory(), routes })

router.beforeEach((to) => {
  const auth = useAuthStore()
  if (to.meta.publik) return auth.masuk ? '/' : true
  if (!auth.masuk) return '/masuk'
  if (to.meta.peran && !to.meta.peran.includes(auth.peran)) return '/'
  return true
})

export default router
