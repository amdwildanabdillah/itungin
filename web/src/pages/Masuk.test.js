// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const ganti = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ replace: ganti }) }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi) =>
    aksi === 'daftarPengguna'
      ? { ok: true, data: { pengguna: [{ id: 'pemilik', nama: 'Pemilik', peran: 'pemilik' }] }, jaringan: false }
      : { ok: false, data: null, galat: 'PIN salah', jaringan: false },
  ),
  aturPemantau: () => {},
}))

import Masuk from './Masuk.vue'
import { panggil } from '../lib/api'

const tekan = (key) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
const titikTerisi = (w) => w.findAll('[role=img] span.bg-ink').length
let wrapper

beforeEach(async () => {
  setActivePinia(createPinia())
  localStorage.setItem('kp_pengguna_terakhir', 'pemilik') // nama terakhir langsung terpilih: layar PIN tampil
  panggil.mockClear()
  ganti.mockClear()
  wrapper = mount(Masuk, { global: { plugins: [createPinia()] } })
  await flushPromises()
})
afterEach(() => {
  wrapper.unmount()
  localStorage.clear()
})

describe('layar Masuk: merek', () => {
  it('logo Itungin di atas nama, slogan satu baris, dan kaki versi', async () => {
    const img = wrapper.find('header img')
    expect(decodeURIComponent(img.attributes('src'))).toContain('#2f5bff') // logo Itungin (svg biru)
    expect(wrapper.find('h1').text()).toBe('Itungin')
    expect(wrapper.find('header').text()).toContain('Kasir dan stok untuk usaha kecil, langsung di Google Sheet-mu.')
    // logo ada sebelum nama di dalam kepala halaman
    const html = wrapper.find('header').html()
    expect(html.indexOf('<img')).toBeLessThan(html.indexOf('<h1'))
    expect(wrapper.text()).toMatch(/Itungin v\d+\.\d+\.\d+ · dibuat oleh Vixel Creative/)
  })
})

describe('layar Masuk: usaha yang belum dipasang', () => {
  it('perluSetup dari server: dialihkan ke /setup', async () => {
    wrapper.unmount()
    panggil.mockImplementationOnce(async () => ({ ok: true, data: { pengguna: [], perluSetup: true }, jaringan: false }))
    ganti.mockClear()
    wrapper = mount(Masuk, { global: { plugins: [createPinia()] } })
    await flushPromises()
    expect(ganti).toHaveBeenCalledWith('/setup')
  })
})

describe('layar Masuk: satu tombol keyboard = satu titik PIN', () => {
  it('layar PIN tampil dengan nol titik terisi', () => {
    expect(wrapper.text()).toContain('Masuk sebagai Pemilik')
    expect(titikTerisi(wrapper)).toBe(0)
  })
  it('satu tombol angka mengisi tepat satu titik, bukan dua', async () => {
    tekan('5')
    await flushPromises()
    expect(titikTerisi(wrapper)).toBe(1)
  })
  it('tiga tombol angka mengisi tiga titik, bukan enam', async () => {
    for (const k of '123') tekan(k)
    await flushPromises()
    expect(titikTerisi(wrapper)).toBe(3)
    expect(panggil.mock.calls.filter(([a]) => a === 'masuk')).toHaveLength(0) // belum 6 digit: belum terkirim
  })
  it('satu Backspace menghapus tepat satu titik, bukan dua', async () => {
    for (const k of '1234') tekan(k)
    await flushPromises()
    expect(titikTerisi(wrapper)).toBe(4)
    tekan('Backspace')
    await flushPromises()
    expect(titikTerisi(wrapper)).toBe(3)
  })
  it('enam tombol angka mengirim PIN satu kali dengan enam digit yang diketik', async () => {
    for (const k of '482916') tekan(k)
    await flushPromises()
    const kirim = panggil.mock.calls.filter(([a]) => a === 'masuk')
    expect(kirim).toHaveLength(1)
    expect(kirim[0][1]).toEqual({ id: 'pemilik', pin: '482916' })
  })
  it('Enter tidak melakukan apa-apa di layar Masuk (PIN terkirim otomatis di digit terakhir)', async () => {
    tekan('5')
    tekan('Enter')
    await flushPromises()
    expect(titikTerisi(wrapper)).toBe(1)
    expect(panggil.mock.calls.filter(([a]) => a === 'masuk')).toHaveLength(0)
  })
  it('mengetuk tombol layar tetap satu titik per ketukan', async () => {
    await wrapper.findAll('button').find((b) => b.text() === '9').trigger('click')
    expect(titikTerisi(wrapper)).toBe(1)
  })
})
