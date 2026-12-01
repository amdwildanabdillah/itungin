// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('vue-router', () => ({ useRouter: () => ({ replace: vi.fn() }) }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi) =>
    aksi === 'ambilPengaturan'
      ? { ok: true, data: { pengaturan: { nama_usaha: 'W', email_pemilik: '', jam_laporan: '21:00', terakhir_laporan: '', terakhir_cadangan: '', qris_diperbarui: '', versi_skrip: '0.10.0' } } }
      : { ok: true, data: { kasir: [], ada: false } },
  ),
  aturPemantau: () => {},
}))

import Pengaturan from './Pengaturan.vue'
import { useAuthStore } from '../stores/auth'
import { usePwaStore } from '../stores/pwa'

let w
afterEach(() => {
  w?.unmount()
  localStorage.clear()
})
const pasang = async (keadaan) => {
  localStorage.setItem('kp_tur_selesai', '1')
  const pinia = createPinia()
  setActivePinia(pinia)
  Object.assign(useAuthStore(), { token: 't', peran: 'pemilik', id: 'pemilik', nama: 'Pemilik' })
  Object.assign(usePwaStore(), { bisaPasang: false, petunjukIos: false, terpasang: false, ...keadaan })
  w = mount(Pengaturan, { global: { plugins: [pinia], stubs: { RouterLink: true, PengaturanQris: true, KelolaKasir: true, PitaStatus: true, PitaDemo: true } } })
  await flushPromises()
}

describe('Pengaturan: pasang aplikasi', () => {
  it('tombol "Pasang aplikasi" tetap ada saat bisa dipasang, dan memanggil pemasangan', async () => {
    await pasang({ bisaPasang: true })
    const pwa = usePwaStore()
    pwa.pasang = vi.fn(async () => {})
    await w.findAll('button').find((b) => b.text() === 'Pasang aplikasi').trigger('click')
    expect(pwa.pasang).toHaveBeenCalled()
    expect(w.find('[data-testid=kartu-pasang]').exists()).toBe(true) // kartu saran juga tampil di Pengaturan
  })
  it('iOS: petunjuk satu kalimat; terpasang: keterangan sudah terpasang dan tanpa kartu', async () => {
    await pasang({ petunjukIos: true })
    expect(w.text()).toContain('ketuk Bagikan, lalu Tambah ke Layar Utama')
    w.unmount()
    await pasang({ terpasang: true })
    expect(w.text()).toContain('sudah terpasang')
    expect(w.find('[data-testid=kartu-pasang]').exists()).toBe(false)
  })
})
