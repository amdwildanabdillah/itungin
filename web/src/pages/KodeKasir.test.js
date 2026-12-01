// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const BARANG = [
  { id: 'a1', nama: 'Kopi Sachet', kategori: 'Minuman', satuan: 'sachet', harga_jual: 1500, stok: 10, batas_minimum: 2, kode: ['8991234567890'] },
  { id: 'a2', nama: 'Teh Botol', kategori: 'Minuman', satuan: 'botol', harga_jual: 5000, stok: 0, batas_minimum: 2, kode: [] },
  { id: 'a3', nama: 'Gula Pasir', kategori: 'Sembako', satuan: 'kg', harga_jual: 17000, stok: 8, batas_minimum: 2, kode: [] },
]
const sedia = vi.hoisted(() => ({ kaitkan: null }))
vi.mock('vue-router', () => ({ useRouter: () => ({ replace: vi.fn() }) }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi, data) => {
    if (aksi === 'ambilBarang') return { ok: true, data: { barang: BARANG.map((b) => ({ ...b, kode: [...b.kode] })) } }
    if (aksi === 'kaitkanKode') return sedia.kaitkan(data)
    return { ok: true, data: {} }
  }),
  aturPemantau: () => {},
}))

import Kasir from './Kasir.vue'
import { panggil } from '../lib/api'
import { useAuthStore } from '../stores/auth'
import { useKeranjangStore } from '../stores/keranjang'
import { useKoneksiStore } from '../stores/koneksi'
import { useProdukStore } from '../stores/produk'
import { useShiftStore } from '../stores/shift'

let w
beforeEach(() => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  panggil.mockClear()
  localStorage.setItem('kp_tur_selesai', '1')
  sedia.kaitkan = (d) => ({ ok: true, data: { barang: { ...BARANG.find((b) => b.id === d.id_barang), kode: [d.kode] }, ulang: false } })
})
afterEach(() => {
  w?.unmount()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
  localStorage.clear()
})
const pasang = async () => {
  const pinia = createPinia()
  setActivePinia(pinia)
  Object.assign(useAuthStore(), { token: 't', peran: 'kasir', id: 'k1', nama: 'K' })
  w = mount(Kasir, { attachTo: document.body, global: { plugins: [pinia], stubs: { RouterLink: true, PitaStatus: true, PitaDemo: true, TurPemilik: true } } })
  await flushPromises()
}
const cari = () => document.body.querySelector('input[type=search]')
const ketikLaluEnter = async (teks) => {
  const el = cari()
  el.value = teks
  el.dispatchEvent(new Event('input', { bubbles: true }))
  await flushPromises()
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  await flushPromises()
}

describe('Kasir: scanner fisik di kolom cari', () => {
  it('kode yang cocok persis lalu Enter memasukkan barang ke keranjang dan mengosongkan kolom cari', async () => {
    await pasang()
    await ketikLaluEnter('8991234567890')
    expect(useKeranjangStore().jumlahDari('a1')).toBe(1)
    expect(cari().value).toBe('')
    await ketikLaluEnter('8991234567890') // pindai lagi: jumlah naik
    expect(useKeranjangStore().jumlahDari('a1')).toBe(2)
  })
  it('kata biasa yang tidak ketemu tidak membuka panel kode', async () => {
    await pasang()
    await ketikLaluEnter('kopi')
    expect(document.body.querySelector('[data-testid=kode-belum-dikenal]')).toBeNull()
    expect(useKeranjangStore().jumlah).toBe(0)
  })
  it('kode tak dikenal membuka panel; memilih barang memanggil kaitkanKode, lalu barang masuk keranjang dan kode dikenali', async () => {
    await pasang()
    await ketikLaluEnter('5551230000')
    expect(document.body.querySelector('[data-testid=kode-baru]').textContent).toBe('5551230000')
    const pilih = [...document.body.querySelectorAll('[aria-label="Pilih barang"] button')].find((b) => b.textContent.includes('Gula Pasir'))
    pilih.click()
    await flushPromises()
    expect(panggil).toHaveBeenCalledWith('kaitkanKode', { id_barang: 'a3', kode: '5551230000' }, 't')
    expect(document.body.querySelector('[data-testid=kode-belum-dikenal]')).toBeNull()
    expect(useKeranjangStore().jumlahDari('a3')).toBe(1)
    expect(useProdukStore().cari('a3').kode).toEqual(['5551230000'])
    await ketikLaluEnter('5551230000') // sekarang dikenal
    expect(useKeranjangStore().jumlahDari('a3')).toBe(2)
  })
  it('galat server (kode milik barang lain) tampil di panel dan panel tetap terbuka', async () => {
    sedia.kaitkan = () => ({ ok: false, galat: 'Kode ini sudah dipakai barang "Kopi Sachet"', data: { kode: 'bentrok' } })
    await pasang()
    await ketikLaluEnter('5551230000')
    ;[...document.body.querySelectorAll('[aria-label="Pilih barang"] button')][0].click()
    await flushPromises()
    expect(document.body.querySelector('[role=alert]').textContent).toContain('sudah dipakai barang "Kopi Sachet"')
    expect(document.body.querySelector('[data-testid=kode-belum-dikenal]')).toBeTruthy()
    expect(useKeranjangStore().jumlah).toBe(0)
  })
  it('offline: hanya pesan, tidak ada panel dan tidak ada panggilan kaitkanKode', async () => {
    await pasang()
    useKoneksiStore().perangkatOnline = false
    await ketikLaluEnter('5551230000')
    expect(document.body.querySelector('[data-testid=kode-belum-dikenal]')).toBeNull()
    expect(document.body.textContent).toContain('butuh internet')
    expect(panggil.mock.calls.some((c) => c[0] === 'kaitkanKode')).toBe(false)
  })
})
