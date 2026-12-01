// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const ganti = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ replace: ganti }) }))
const jawab = vi.hoisted(() => ({ reset: { ok: true, data: { jenis: 'toko' } } }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi) => (aksi === 'resetDemo' ? jawab.reset : { ok: false, galat: 'x', data: null })),
  aturPemantau: () => {},
}))

import PitaDemo from './PitaDemo.vue'
import { useAuthStore } from '../stores/auth'
import { panggil } from '../lib/api'

let w
const pasang = (peran = 'pemilik') => {
  setActivePinia(createPinia())
  const pinia = createPinia()
  setActivePinia(pinia)
  const auth = useAuthStore()
  Object.assign(auth, { token: 't', peran, id: peran === 'pemilik' ? 'pemilik' : 'k1', nama: 'X' })
  w = mount(PitaDemo, { attachTo: document.body, global: { plugins: [pinia] } })
}
beforeEach(() => {
  vi.stubEnv('VITE_MODE_DEMO', 'true')
  jawab.reset = { ok: true, data: { jenis: 'toko' } }
  panggil.mockClear()
  ganti.mockClear()
})
afterEach(() => {
  w?.unmount()
  vi.unstubAllEnvs()
  localStorage.clear()
  document.body.innerHTML = ''
})

describe('pita demo', () => {
  it('tampil di mode demo, dengan tombol Reset hanya untuk Pemilik', () => {
    pasang('pemilik')
    expect(w.text()).toContain('Mode demo, data contoh')
    expect(w.findAll('button').some((b) => b.text() === 'Reset')).toBe(true)
    w.unmount()
    pasang('kasir')
    expect(w.text()).toContain('Mode demo, data contoh')
    expect(w.findAll('button').some((b) => b.text() === 'Reset')).toBe(false)
  })
  it('tidak tampil di luar mode demo', () => {
    vi.stubEnv('VITE_MODE_DEMO', 'false')
    pasang('pemilik')
    expect(w.text()).not.toContain('Mode demo')
  })
  it('Reset: meminta konfirmasi dulu, lalu memanggil resetDemo, keluar, dan kembali ke Masuk', async () => {
    pasang('pemilik')
    await w.findAll('button').find((b) => b.text() === 'Reset').trigger('click')
    expect(panggil).not.toHaveBeenCalledWith('resetDemo', expect.anything(), expect.anything())
    const semua = [...document.body.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Reset')
    expect(semua.length).toBe(2) // tombol pita dan tombol konfirmasi
    semua.at(-1).click()
    await flushPromises()
    expect(panggil.mock.calls.some((c) => c[0] === 'resetDemo')).toBe(true)
    expect(ganti).toHaveBeenCalledWith('/masuk')
    expect(useAuthStore().masuk).toBe(false)
  })
})
