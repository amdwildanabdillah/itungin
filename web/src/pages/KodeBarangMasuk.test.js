// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const BARANG = [
  { id: 'a1', nama: 'Kopi Sachet', kategori: '', satuan: 'sachet', harga_jual: 1500, harga_modal: 1200, stok: 10, batas_minimum: 2, aktif: true, kode: ['8991234567890'] },
  { id: 'a2', nama: 'Teh Botol', kategori: '', satuan: 'botol', harga_jual: 5000, harga_modal: 3800, stok: 4, batas_minimum: 2, aktif: true, kode: [] },
]
vi.mock('vue-router', () => ({ useRouter: () => ({ replace: vi.fn() }) }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi) => (aksi === 'ambilBarang' ? { ok: true, data: { barang: BARANG } } : { ok: true, data: { entri: [] } })),
  aturPemantau: () => {},
}))
import BarangMasuk from './BarangMasuk.vue'
import { useAuthStore } from '../stores/auth'

let w
beforeEach(() => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  localStorage.setItem('kp_tur_selesai', '1')
})
afterEach(() => {
  w?.unmount()
  document.body.innerHTML = ''
  localStorage.clear()
})
const enter = async (teks) => {
  const el = document.body.querySelector('input[type=search]')
  el.value = teks
  el.dispatchEvent(new Event('input', { bubbles: true }))
  await flushPromises()
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  await flushPromises()
}

describe('Barang masuk: scanner fisik', () => {
  it('kode yang cocok persis lalu Enter menambah barang ke daftar sekali saja', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    Object.assign(useAuthStore(), { token: 't', peran: 'pemilik', id: 'pemilik', nama: 'P' })
    w = mount(BarangMasuk, { attachTo: document.body, global: { plugins: [pinia], stubs: { RouterLink: true, PitaStatus: true, PitaDemo: true, TurPemilik: true } } })
    await flushPromises()
    await enter('8991234567890')
    expect(document.body.textContent).toContain('Kopi Sachet')
    expect(document.body.querySelectorAll('input[inputmode=numeric]').length).toBeGreaterThan(0)
    const sebelum = document.body.querySelectorAll('button[aria-label^="Buang"], button[aria-label^="Hapus"]').length
    await enter('8991234567890')
    expect(document.body.textContent).toContain('sudah ada di daftar')
    expect(document.body.querySelectorAll('button[aria-label^="Buang"], button[aria-label^="Hapus"]').length).toBe(sebelum)
    await enter('9990000000')
    expect(document.body.textContent).toContain('belum terdaftar')
  })
})
