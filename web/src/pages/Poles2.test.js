// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('vue-router', () => ({ useRouter: () => ({ replace: vi.fn() }) }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi) =>
    aksi === 'daftarPengguna'
      ? { ok: true, data: { pengguna: [{ id: 'pemilik', nama: 'Pemilik', peran: 'pemilik' }] }, jaringan: false }
      : { ok: false, galat: 'x', data: null },
  ),
  aturPemantau: () => {},
}))

import Masuk from './Masuk.vue'
import PitaStatus from '../components/PitaStatus.vue'
import { useAuthStore } from '../stores/auth'
import { usePwaStore } from '../stores/pwa'

let w
afterEach(() => {
  w?.unmount()
  localStorage.clear()
})

describe('Masuk: layar pendek dan slogan', () => {
  beforeEach(async () => {
    localStorage.setItem('kp_pengguna_terakhir', 'pemilik') // langsung ke langkah PIN
    setActivePinia(createPinia())
    w = mount(Masuk, { global: { plugins: [createPinia()] } })
    await flushPromises()
  })
  it('tinggi tepat satu layar (100dvh) dan jarak mengecil di layar pendek', () => {
    const k = w.find('main').classes().join(' ')
    expect(k).toContain('h-dvh')
    expect(k).toContain('[@media(max-height:800px)]:gap-3')
    expect(k).not.toContain('min-h-dvh')
  })
  it('logo mengecil di layar pendek', () => {
    expect(w.find('header img').classes().join(' ')).toContain('[@media(max-height:800px)]:h-10')
  })
  it('tombol angka 48 px di layar pendek (64 px di layar tinggi), jarak kecil', () => {
    const angka = w.findAll('button').find((b) => b.text() === '5')
    expect(angka.classes()).toEqual(expect.arrayContaining(['h-16', '[@media(max-height:800px)]:h-12']))
    expect(w.find('.grid-cols-3').classes().join(' ')).toContain('[@media(max-height:800px)]:gap-2')
  })
  it('slogan: seimbang antar baris, dan "Google Sheet-mu." tidak terputus di tanda hubung', () => {
    const p = w.find('p.slogan')
    expect(p.classes()).toContain('text-balance')
    const jaga = p.find('span')
    expect(jaga.text()).toBe('Google Sheet-mu.')
    expect(jaga.classes()).toContain('whitespace-nowrap')
  })
  it('layar lebar: logo, nama, dan slogan di formulir disembunyikan (sudah ada di panel merek), versi di panel', () => {
    expect(w.find('header img').classes()).toContain('lg:hidden')
    expect(w.find('h1').classes()).toContain('lg:hidden')
    expect(w.find('p.slogan').classes()).toContain('lg:hidden')
    expect(w.find('[data-testid=panel-merek]').exists()).toBe(true)
  })
})

describe('pita status tidak lagi menawarkan pasang di semua halaman', () => {
  it('Android/desktop dan iOS: tidak ada tombol "Pasang ke layar utama" maupun petunjuk iOS di pita', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    Object.assign(useAuthStore(), { token: 't', peran: 'kasir', id: 'k', nama: 'K' })
    Object.assign(usePwaStore(), { bisaPasang: true, petunjukIos: true })
    w = mount(PitaStatus, { global: { plugins: [pinia] } })
    await flushPromises()
    expect(w.text()).not.toContain('Pasang ke layar utama')
    expect(w.text()).not.toContain('Tambahkan ke Layar Utama')
  })
})

describe('Dashboard di HP: kartu angka tersusun ke bawah tanpa geser', () => {
  const sumber = readFileSync(join(process.cwd(), 'src/pages/Dashboard.vue'), 'utf8')
  const kartu = readFileSync(join(process.cwd(), 'src/components/KartuAngka.vue'), 'utf8')
  it('Omzet dan Untung dua kolom, Transaksi satu baris sendiri, satu kolom di bawah 340 px', () => {
    expect(sumber).toContain('grid grid-cols-2 gap-3 max-[339px]:grid-cols-1 lg:grid-cols-3')
    expect(sumber).toMatch(/<KartuAngka class="col-span-2 max-\[339px\]:col-span-1 lg:col-span-1" label="Transaksi hari ini"/)
  })
  it('tidak ada lagi baris kartu yang bisa digeser', () => {
    expect(sumber).not.toContain('snap-x')
    expect(sumber).not.toMatch(/Omzet hari ini[\s\S]{0,200}overflow-x-auto/)
    expect(kartu).not.toContain('min-w-[230px]')
    expect(kartu).not.toContain('snap-start')
    expect(kartu).toContain('min-w-0')
  })
})
