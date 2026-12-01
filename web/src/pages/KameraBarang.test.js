// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const BARANG = [
  { id: 'a1', nama: 'Kopi Sachet', kategori: '', satuan: 'sachet', harga_jual: 1500, harga_modal: 1200, stok: 10, batas_minimum: 2, aktif: true, kode: ['8991234567890'] },
  { id: 'a2', nama: 'Teh Botol', kategori: '', satuan: 'botol', harga_jual: 5000, harga_modal: 3800, stok: 4, batas_minimum: 2, aktif: true, kode: [] },
  { id: 'a3', nama: 'Lama Nonaktif', kategori: '', satuan: 'pcs', harga_jual: 1000, harga_modal: 500, stok: 1, batas_minimum: 0, aktif: false, kode: ['7770001112223'] },
]
const kamera = vi.hoisted(() => ({ buka: null }))
const sedia = vi.hoisted(() => ({ query: {} }))
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
vi.mock('vue-router', () => ({ useRouter: () => router, useRoute: () => ({ query: sedia.query }) }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi, data) => {
    if (aksi === 'ambilBarang') return { ok: true, data: { barang: BARANG.map((b) => ({ ...b, kode: [...b.kode] })) } }
    if (aksi === 'kaitkanKode') return { ok: true, data: { barang: { ...BARANG.find((b) => b.id === data.id_barang), kode: [data.kode] }, ulang: false } }
    return { ok: true, data: { entri: [] } }
  }),
  aturPemantau: () => {},
}))
vi.mock('../lib/pindai', async (asli) => ({
  ...(await asli()),
  bunyiBip: vi.fn(),
  mulaiPindai: (o) => {
    kamera.buka = o
    return { siap: Promise.resolve({ mesin: 'palsu' }), berhenti: vi.fn(), lampu: { ada: false, atur: async () => false } }
  },
}))
import Barang from './Barang.vue'
import BarangMasuk from './BarangMasuk.vue'
import { panggil } from '../lib/api'
import { useAuthStore } from '../stores/auth'

let w
beforeEach(() => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  localStorage.setItem('kp_tur_selesai', '1')
  panggil.mockClear()
  router.push.mockClear()
  router.replace.mockClear()
  sedia.query = {}
})
afterEach(() => {
  w?.unmount()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
  localStorage.clear()
})
const pasang = async (halaman) => {
  const pinia = createPinia()
  setActivePinia(pinia)
  Object.assign(useAuthStore(), { token: 't', peran: 'pemilik', id: 'pemilik', nama: 'P' })
  w = mount(halaman, { attachTo: document.body, global: { plugins: [pinia], stubs: { RouterLink: true, PitaStatus: true, PitaDemo: true, TurPemilik: true } } })
  await flushPromises()
}
const bukaKamera = async () => {
  document.body.querySelector('[data-testid=buka-pindai]').click()
  await flushPromises()
}
const pindai = async (kode) => {
  kamera.buka.saatKode(kode)
  await flushPromises()
}

describe('Barang masuk: pemindai kamera', () => {
  it('kode dikenal menambah baris dengan jumlah 1, lalu +1 bila barangnya sudah ada di daftar', async () => {
    await pasang(BarangMasuk)
    await bukaKamera()
    await pindai('8991234567890')
    const jumlah = () => [...document.body.querySelectorAll('input[inputmode=numeric]')].map((i) => i.value)
    expect(document.body.textContent).toContain('Yang masuk (1)')
    expect(jumlah()[0]).toBe('1')
    await pindai('8991234567890')
    expect(document.body.textContent).toContain('Yang masuk (1)')
    expect(jumlah()[0]).toBe('2')
  })
  it('barang nonaktif tidak ditambahkan dan diberi pesan', async () => {
    await pasang(BarangMasuk)
    await bukaKamera()
    await pindai('7770001112223')
    expect(document.body.textContent).toContain('nonaktif')
    expect(document.body.textContent).not.toContain('Yang masuk')
  })
  it('kode asing membuka panel; pemilik bisa membuat barang baru dari kode itu', async () => {
    await pasang(BarangMasuk)
    await bukaKamera()
    await pindai('5551230000')
    expect(document.body.querySelector('[data-testid=kode-baru]').textContent).toBe('5551230000')
    document.body.querySelector('[data-testid=kode-barang-baru]').click()
    await flushPromises()
    expect(router.push).toHaveBeenCalledWith({ path: '/barang', query: { kode: '5551230000' } })
  })
  it('mengaitkan kode asing ke barang menambahkannya ke daftar masuk', async () => {
    await pasang(BarangMasuk)
    await bukaKamera()
    await pindai('5551230000')
    ;[...document.body.querySelectorAll('[aria-label="Pilih barang"] button')].find((b) => b.textContent.includes('Teh Botol')).click()
    await flushPromises()
    expect(panggil).toHaveBeenCalledWith('kaitkanKode', { id_barang: 'a2', kode: '5551230000' }, 't')
    expect(document.body.textContent).toContain('Yang masuk (1)')
  })
})

describe('Barang: pencarian dengan kamera dan barang baru dari kode', () => {
  it('kode dikenal mengisi kolom cari dengan barangnya dan menutup lembar', async () => {
    await pasang(Barang)
    await bukaKamera()
    await pindai('8991234567890')
    expect(document.body.querySelector('input[type=search]').value).toBe('Kopi Sachet')
    expect(document.body.querySelector('[data-testid=lembar-pindai]')).toBeNull()
  })
  it('kode barang nonaktif berpindah ke filter Nonaktif supaya barangnya terlihat', async () => {
    await pasang(Barang)
    await bukaKamera()
    await pindai('7770001112223')
    expect(document.body.querySelector('input[type=search]').value).toBe('Lama Nonaktif')
    expect(document.body.querySelector('[aria-pressed=true]').textContent.trim()).toBe('Nonaktif')
  })
  it('datang dengan ?kode= membuka formulir barang baru dengan kode terisi dan membersihkan alamat', async () => {
    sedia.query = { kode: 'ITG-ABC234' }
    await pasang(Barang)
    expect(router.replace).toHaveBeenCalledWith({ path: '/barang' })
    expect(document.body.textContent).toContain('Tambah barang')
    expect(document.body.textContent).toContain('ITG-ABC234')
  })
  it('?kode= yang tidak sah diabaikan (tidak membuka formulir)', async () => {
    sedia.query = { kode: '=cmd|x' }
    await pasang(Barang)
    expect(document.body.textContent).not.toContain('=cmd|x')
    expect(document.body.querySelector('form')).toBeNull()
  })
})
