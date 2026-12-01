// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const BARANG = () => [
  { id: 'a1', nama: 'Kopi Sachet', kategori: '', satuan: 'sachet', harga_jual: 1500, harga_modal: 1200, stok: 10, batas_minimum: 2, aktif: true, kode: ['8991234567890'] },
  { id: 'a2', nama: 'Teh Botol', kategori: '', satuan: 'botol', harga_jual: 5000, harga_modal: 3800, stok: 4, batas_minimum: 2, aktif: true, kode: [] },
  { id: 'a3', nama: 'Gula Pasir', kategori: '', satuan: 'kg', harga_jual: 17000, harga_modal: 15000, stok: 8, batas_minimum: 2, aktif: true, kode: [] },
  { id: 'a4', nama: 'Lama Nonaktif', kategori: '', satuan: 'pcs', harga_jual: 1000, harga_modal: 500, stok: 1, batas_minimum: 0, aktif: false, kode: [] },
]
const sedia = vi.hoisted(() => ({ buat: null }))
vi.mock('vue-router', () => ({ useRouter: () => ({ replace: vi.fn() }) }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi, data) => {
    if (aksi === 'ambilBarang') return { ok: true, data: { barang: BARANG() } }
    if (aksi === 'buatKode') return sedia.buat(data)
    return { ok: true, data: {} }
  }),
  aturPemantau: () => {},
}))
import LabelBarang from './LabelBarang.vue'
import { panggil } from '../lib/api'
import { useAuthStore } from '../stores/auth'
import { useKoneksiStore } from '../stores/koneksi'

let w
let cetak
beforeEach(() => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  localStorage.setItem('kp_tur_selesai', '1')
  panggil.mockClear()
  cetak = vi.fn()
  window.print = cetak
  sedia.buat = (d) => ({
    ok: true,
    data: {
      hasil: d.id_barang.map((id) => ({ id, kode: `ITG-${id.toUpperCase()}AAAA`.slice(0, 10), baru: true })),
      barang: d.id_barang.map((id) => ({ ...BARANG().find((b) => b.id === id), kode: [`ITG-${id.toUpperCase()}AAAA`.slice(0, 10)] })),
    },
  })
})
afterEach(() => {
  w?.unmount()
  document.body.innerHTML = ''
  localStorage.clear()
})
const pasang = async () => {
  const pinia = createPinia()
  setActivePinia(pinia)
  Object.assign(useAuthStore(), { token: 't', peran: 'pemilik', id: 'pemilik', nama: 'P' })
  w = mount(LabelBarang, { attachTo: document.body, global: { plugins: [pinia], stubs: { RouterLink: true, PitaStatus: true, PitaDemo: true, TurPemilik: true } } })
  await flushPromises()
}
const ringkas = () => document.body.querySelector('[data-testid=label-ringkas]').textContent.replace(/\s+/g, ' ').trim()
const klik = async (uji) => {
  document.body.querySelector(`[data-testid=${uji}]`).click()
  await flushPromises()
}
const centang = async (nama, ya) => {
  const c = document.body.querySelector(`[data-uji="label-${nama}"]`)
  c.checked = ya
  c.dispatchEvent(new Event('change', { bubbles: true }))
  await flushPromises()
}

describe('Cetak label', () => {
  it('bawaan: barang aktif yang belum punya kode terpilih (yang sudah berkode dan nonaktif tidak)', async () => {
    await pasang()
    expect(ringkas()).toBe('2 barang · 2 label · 1 lembar · 2 kode akan dibuat')
    expect(document.body.querySelector('[data-uji="label-Teh Botol"]').checked).toBe(true)
    expect(document.body.querySelector('[data-uji="label-Kopi Sachet"]').checked).toBe(false)
    expect(document.body.querySelector('[data-uji="label-Lama Nonaktif"]')).toBeNull() // barang nonaktif tidak ditawarkan
  })
  it('salinan dan tata letak mengubah hitungan lembar (24 dan 65 label per lembar)', async () => {
    await pasang()
    await klik('label-semua') // 3 barang aktif
    const salinan = document.body.querySelector('[data-testid=label-salinan]')
    salinan.value = '10'
    salinan.dispatchEvent(new Event('input', { bubbles: true }))
    await flushPromises()
    expect(ringkas()).toContain('3 barang · 30 label · 2 lembar')
    const kecil = document.body.querySelector('input[type=radio][value="kecil-5x13"]')
    kecil.click()
    kecil.dispatchEvent(new Event('change', { bubbles: true }))
    await flushPromises()
    expect(ringkas()).toContain('30 label · 1 lembar')
  })
  it('cetak membuat kode lebih dulu (buatKode), lalu memanggil dialog cetak', async () => {
    await pasang()
    await klik('label-cetak')
    expect(panggil).toHaveBeenCalledWith('buatKode', { id_barang: ['a2', 'a3'] }, 't')
    expect(cetak).toHaveBeenCalledTimes(1)
    // kode baru sudah di salinan lokal: area cetak memuat label dengan kode itu, dan tidak butuh buatKode lagi
    expect(document.body.querySelectorAll('[data-testid=area-cetak] svg').length).toBe(2)
    expect(ringkas()).not.toContain('kode akan dibuat')
    panggil.mockClear()
    await klik('label-cetak')
    expect(panggil.mock.calls.some((c) => c[0] === 'buatKode')).toBe(false)
    expect(cetak).toHaveBeenCalledTimes(2)
  })
  it('barang yang sudah berkode dicetak dengan kodenya tanpa memanggil server', async () => {
    await pasang()
    await klik('label-semua')
    await centang('Teh Botol', false)
    await centang('Gula Pasir', false)
    await centang('Kopi Sachet', true)
    await klik('label-cetak')
    expect(panggil.mock.calls.some((c) => c[0] === 'buatKode')).toBe(false)
    expect(cetak).toHaveBeenCalled()
    expect(document.body.querySelector('[data-testid=area-cetak]').textContent).toContain('8991234567890')
  })
  it('lebih dari 100 barang tanpa kode dibuat per potongan 100', async () => {
    await pasang()
    const banyak = Array.from({ length: 150 }, (_, i) => ({ id: `x${i}`, nama: `Barang ${i}`, kategori: '', satuan: 'pcs', harga_jual: 1000, harga_modal: 500, stok: 1, batas_minimum: 0, aktif: true, kode: [] }))
    const { useKelolaStore } = await import('../stores/kelola')
    useKelolaStore().barang = banyak
    await klik('label-belum')
    expect(ringkas()).toContain('150 barang')
    await klik('label-cetak')
    const panggilan = panggil.mock.calls.filter((c) => c[0] === 'buatKode')
    expect(panggilan.map((c) => c[1].id_barang.length)).toEqual([100, 50])
  })
  it('galat server tidak membuka dialog cetak dan ditampilkan', async () => {
    sedia.buat = () => ({ ok: false, galat: 'Server sibuk. Coba lagi.' })
    await pasang()
    await klik('label-cetak')
    expect(cetak).not.toHaveBeenCalled()
    expect(document.body.querySelector('[role=alert]').textContent).toContain('Server sibuk')
  })
  it('offline dengan barang yang butuh kode: pesan jelas, tanpa panggilan', async () => {
    await pasang()
    useKoneksiStore().perangkatOnline = false
    await klik('label-cetak')
    expect(cetak).not.toHaveBeenCalled()
    expect(document.body.querySelector('[role=alert]').textContent).toContain('butuh internet')
    expect(panggil.mock.calls.some((c) => c[0] === 'buatKode')).toBe(false)
  })
  it('tombol cetak mati bila tidak ada barang terpilih', async () => {
    await pasang()
    ;[...document.body.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Kosongkan').click()
    await flushPromises()
    expect(document.body.querySelector('[data-testid=label-cetak]').disabled).toBe(true)
  })
  it('harga hanya tercetak bila dicentang', async () => {
    await pasang()
    await klik('label-cetak')
    expect(document.body.querySelector('[data-testid=area-cetak]').textContent).not.toContain('5.000')
    await klik('label-harga')
    expect(document.body.querySelector('[data-testid=area-cetak]').textContent).toContain('5.000')
  })
})
