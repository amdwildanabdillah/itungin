// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import TurPemilik from './TurPemilik.vue'
import { useAuthStore } from '../stores/auth'
import { useTurStore } from '../stores/tur'

let w
let tur
const pasang = async (peran) => {
  const pinia = createPinia()
  setActivePinia(pinia)
  Object.assign(useAuthStore(), { token: 't', peran, id: peran === 'pemilik' ? 'pemilik' : 'k1', nama: 'X' })
  tur = useTurStore()
  w = mount(TurPemilik, { attachTo: document.body, global: { plugins: [pinia] } })
  await flushPromises()
}
const teksDialog = () => document.body.textContent
const tombol = (teks) => [...document.body.querySelectorAll('button')].find((b) => b.textContent.trim() === teks)
beforeEach(() => localStorage.clear())
afterEach(() => {
  w?.unmount()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('tur pemilik (komponen)', () => {
  it('Pemilik pertama kali: tur muncul di langkah 1', async () => {
    await pasang('pemilik')
    expect(tur.terbuka).toBe(true)
    expect(teksDialog()).toContain('1. Cara jual')
    expect(teksDialog()).toContain('Langkah 1 dari 3')
  })
  it('Kasir: tidak pernah muncul', async () => {
    await pasang('kasir')
    expect(tur.terbuka).toBe(false)
    expect(teksDialog()).not.toContain('Cara jual')
  })
  it('melewati ketiga langkah dengan Lanjut, lalu Selesai menandai perangkat', async () => {
    await pasang('pemilik')
    tombol('Lanjut').click()
    await flushPromises()
    expect(teksDialog()).toContain('2. Tambah barang')
    tombol('Lanjut').click()
    await flushPromises()
    expect(teksDialog()).toContain('3. Tutup shift')
    expect(tombol('Lewati')).toBeUndefined() // langkah terakhir: hanya Selesai
    tombol('Selesai').click()
    await flushPromises()
    expect(tur.terbuka).toBe(false)
    expect(localStorage.getItem('kp_tur_selesai')).toBe('1')
  })
  it('Kembali ke langkah sebelumnya', async () => {
    await pasang('pemilik')
    tombol('Lanjut').click()
    await flushPromises()
    tombol('Kembali').click()
    await flushPromises()
    expect(teksDialog()).toContain('1. Cara jual')
  })
  it('Lewati menutup dan menandai: tidak muncul lagi di kunjungan berikutnya', async () => {
    await pasang('pemilik')
    tombol('Lewati').click()
    await flushPromises()
    expect(tur.terbuka).toBe(false)
    w.unmount()
    await pasang('pemilik')
    expect(tur.terbuka).toBe(false)
  })
  it('bisa dibuka lagi dari luar (Pengaturan > Lihat tur lagi), mulai dari langkah 1', async () => {
    localStorage.setItem('kp_tur_selesai', '1')
    await pasang('pemilik')
    expect(tur.terbuka).toBe(false)
    tur.langkah = 2
    tur.buka()
    await flushPromises()
    expect(tur.terbuka).toBe(true)
    expect(teksDialog()).toContain('1. Cara jual')
  })
})
