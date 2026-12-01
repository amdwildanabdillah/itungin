// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const ganti = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ replace: ganti }) }))
const jawab = vi.hoisted(() => ({ demo: null }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi) => (aksi === 'masukDemo' ? jawab.demo : { ok: false, galat: 'x', data: null })),
  aturPemantau: () => {},
}))

import Masuk from './Masuk.vue'
import { panggil } from '../lib/api'

let w
beforeEach(async () => {
  vi.stubEnv('VITE_MODE_DEMO', 'true')
  jawab.demo = { ok: true, data: { token: 't', peran: 'pemilik', id: 'pemilik', nama: 'Pemilik' } }
  setActivePinia(createPinia())
  panggil.mockClear()
  ganti.mockClear()
  w = mount(Masuk, { global: { plugins: [createPinia()] } })
  await flushPromises()
})
afterEach(() => {
  w.unmount()
  vi.unstubAllEnvs()
  localStorage.clear()
})
const tombol = (teks) => w.findAll('button').find((b) => b.text().startsWith(teks))

describe('layar Masuk di mode demo', () => {
  it('menampilkan dua tombol Coba, tanpa daftar nama dan tanpa panggilan daftarPengguna', () => {
    expect(tombol('Coba sebagai Toko')).toBeTruthy()
    expect(tombol('Coba sebagai Warkop')).toBeTruthy()
    expect(w.text()).not.toContain('Pilih nama kamu')
    expect(panggil.mock.calls.some((c) => c[0] === 'daftarPengguna')).toBe(false)
  })
  it('peran bawaan Pemilik: satu ketukan mengirim masukDemo, menyimpan sesi, dan membuka aplikasi', async () => {
    await tombol('Coba sebagai Warkop').trigger('click')
    await flushPromises()
    expect(panggil).toHaveBeenCalledWith('masukDemo', { jenis: 'warkop', peran: 'pemilik' })
    expect(ganti).toHaveBeenCalledWith('/')
    expect(localStorage.getItem('kp_sesi')).toBeTruthy()
  })
  it('peran Kasir dipilih lewat tombol peran', async () => {
    await tombol('Kasir').trigger('click')
    await tombol('Coba sebagai Toko').trigger('click')
    await flushPromises()
    expect(panggil).toHaveBeenCalledWith('masukDemo', { jenis: 'toko', peran: 'kasir' })
  })
  it('server menolak: pesan tampil dan tidak berpindah halaman', async () => {
    jawab.demo = { ok: false, galat: 'Aksi tidak dikenal', data: null }
    await tombol('Coba sebagai Toko').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Aksi tidak dikenal')
    expect(ganti).not.toHaveBeenCalledWith('/')
  })
})
