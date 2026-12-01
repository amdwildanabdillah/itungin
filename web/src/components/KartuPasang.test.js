// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import KartuPasang from './KartuPasang.vue'
import { usePwaStore } from '../stores/pwa'

let w
let pwa
const pasang = (keadaan) => {
  const pinia = createPinia()
  setActivePinia(pinia)
  pwa = usePwaStore()
  Object.assign(pwa, { bisaPasang: false, petunjukIos: false, terpasang: false, ...keadaan })
  w = mount(KartuPasang, { global: { plugins: [pinia] } })
}
beforeEach(() => localStorage.clear())
afterEach(() => w?.unmount())
const tombol = (t) => w.findAll('button').find((b) => b.text() === t)

describe('kartu saran pasang', () => {
  it('Chrome/Edge: judul, tombol Pasang dan Nanti', () => {
    pasang({ bisaPasang: true })
    expect(w.text()).toContain('Pasang Itungin di perangkat ini')
    expect(tombol('Pasang')).toBeTruthy()
    expect(tombol('Nanti')).toBeTruthy()
  })
  it('Pasang memanggil dialog pemasangan peramban', async () => {
    pasang({ bisaPasang: true })
    pwa.pasang = vi.fn(async () => {})
    await tombol('Pasang').trigger('click')
    await flushPromises()
    expect(pwa.pasang).toHaveBeenCalled()
  })
  it('Nanti menutup kartu dan mengingatnya 7 hari di localStorage', async () => {
    pasang({ bisaPasang: true })
    await tombol('Nanti').trigger('click')
    expect(w.find('[data-testid=kartu-pasang]').exists()).toBe(false)
    expect(Number(localStorage.getItem('kp_pasang_nanti'))).toBeGreaterThan(0)
    w.unmount()
    pasang({ bisaPasang: true }) // kunjungan berikutnya
    expect(w.find('[data-testid=kartu-pasang]').exists()).toBe(false)
  })
  it('sudah terpasang (standalone): tidak tampil', () => {
    pasang({ bisaPasang: true, terpasang: true })
    expect(w.find('[data-testid=kartu-pasang]').exists()).toBe(false)
  })
  it('tidak ada yang bisa dipasang: tidak tampil', () => {
    pasang({})
    expect(w.find('[data-testid=kartu-pasang]').exists()).toBe(false)
  })
  it('iOS Safari: satu kalimat petunjuk (Bagikan, lalu Tambah ke Layar Utama), tanpa tombol Pasang', () => {
    pasang({ petunjukIos: true })
    expect(w.text()).toContain('Ketuk Bagikan, lalu Tambah ke Layar Utama.')
    expect(tombol('Pasang')).toBeUndefined()
    expect(tombol('Nanti')).toBeTruthy()
  })
})
