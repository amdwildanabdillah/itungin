// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('vue-router', () => ({ useRouter: () => ({ replace: vi.fn() }) }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi) =>
    aksi === 'ambilPengaturan'
      ? { ok: true, data: { pengaturan: { nama_usaha: 'Warung', email_pemilik: '', jam_laporan: '21:00', terakhir_laporan: '', terakhir_cadangan: '', qris_diperbarui: '', versi_skrip: '0.10.0' } } }
      : { ok: true, data: { kasir: [], ada: false } },
  ),
  aturPemantau: () => {},
}))

import Pengaturan from './Pengaturan.vue'
import { useAuthStore } from '../stores/auth'
import { useTurStore } from '../stores/tur'
import paket from '../../package.json'

let w
afterEach(() => {
  w?.unmount()
  localStorage.clear()
})

describe('halaman Pengaturan: poles', () => {
  it('kaki versi dan tombol "Lihat tur lagi" yang membuka tur dari langkah 1', async () => {
    localStorage.setItem('kp_tur_selesai', '1')
    const pinia = createPinia()
    setActivePinia(pinia)
    Object.assign(useAuthStore(), { token: 't', peran: 'pemilik', id: 'pemilik', nama: 'Pemilik' })
    w = mount(Pengaturan, {
      global: { plugins: [pinia], stubs: { RouterLink: true, PengaturanQris: true, KelolaKasir: true, PitaStatus: true, PitaDemo: true } },
    })
    await flushPromises()
    expect(w.text()).toContain(`Itungin v${paket.version} · dibuat oleh Vixel Creative`)
    const tur = useTurStore()
    expect(tur.terbuka).toBe(false)
    await w.findAll('button').find((b) => b.text() === 'Lihat tur lagi').trigger('click')
    expect(tur.terbuka).toBe(true)
    expect(tur.langkah).toBe(0)
  })
})
