// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const ganti = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ replace: ganti }) }))
const jawab = vi.hoisted(() => ({ setup: null, perluSetup: true }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi) => {
    if (aksi === 'daftarPengguna') return { ok: true, data: { pengguna: [], perluSetup: jawab.perluSetup }, jaringan: false }
    if (aksi === 'setupAwal') return jawab.setup
    return { ok: false, galat: 'x', data: null }
  }),
  aturPemantau: () => {},
}))

import Setup from './Setup.vue'
import { panggil } from '../lib/api'

let w
const pasang = async () => {
  setActivePinia(createPinia())
  w = mount(Setup, { global: { plugins: [createPinia()] } })
  await flushPromises()
}
const isi = async (label, nilai) => {
  const kolom = w.findAll('label').find((l) => l.text().startsWith(label))
  await w.find(`#${kolom.attributes('for')}`).setValue(nilai)
}
const isiSemua = async () => {
  await isi('Kode setup', 'abcd-2345')
  await isi('Nama usaha', 'Warkop Maju')
  await w.findAll('button').find((b) => b.text().startsWith('Warkop')).trigger('click')
  await isi('Email pemilik', 'a@b.co')
  await isi('PIN pemilik', '482916')
  await isi('Ulangi PIN pemilik', '482916')
  await isi('PIN kasir pertama', '735190')
  await isi('Ulangi PIN kasir', '735190')
}

beforeEach(() => {
  jawab.perluSetup = true
  jawab.setup = { ok: true, data: { token: 't', peran: 'pemilik', id: 'pemilik', nama: 'Pemilik' } }
  panggil.mockClear()
  ganti.mockClear()
})
afterEach(() => {
  w?.unmount()
  localStorage.clear()
})

describe('layar Setup', () => {
  it('sudah dipasang: dialihkan ke Masuk', async () => {
    jawab.perluSetup = false
    await pasang()
    expect(ganti).toHaveBeenCalledWith('/masuk')
  })
  it('isian kosong: galat per kolom dan tidak ada permintaan ke server', async () => {
    await pasang()
    await w.find('form').trigger('submit')
    expect(w.text()).toContain('Nama usaha wajib diisi')
    expect(w.text()).toContain('Pilih salah satu jenis usaha')
    expect(panggil).not.toHaveBeenCalledWith('setupAwal', expect.anything(), undefined)
  })
  it('isian sah: mengirim setupAwal tanpa kolom "ulangi", menyimpan sesi, dan masuk ke aplikasi', async () => {
    await pasang()
    await isiSemua()
    await w.find('form').trigger('submit')
    await flushPromises()
    const panggilan = panggil.mock.calls.find((c) => c[0] === 'setupAwal')
    expect(panggilan[1]).toEqual({ kode: 'ABCD2345', nama_usaha: 'Warkop Maju', jenis: 'warkop', email: 'a@b.co', pin_pemilik: '482916', pin_kasir: '735190' })
    expect(ganti).toHaveBeenCalledWith('/')
    expect(localStorage.getItem('kp_sesi')).toBeTruthy()
  })
  it('server menolak kode: galat di kolom kode, tidak berpindah halaman, PIN tidak bocor ke layar', async () => {
    jawab.setup = { ok: false, galat: 'Kode setup salah', data: null }
    await pasang()
    await isiSemua()
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('Kode setup salah')
    expect(ganti).not.toHaveBeenCalledWith('/')
    expect(w.text()).not.toContain('482916')
  })
  it('kode salah berulang: tombol dikunci dan sisa detik tampil', async () => {
    jawab.setup = { ok: false, galat: 'Terlalu banyak percobaan', data: { tahanDetik: 300 } }
    await pasang()
    await isiSemua()
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toMatch(/Coba lagi dalam \d+ detik/)
    expect(w.find('button[type=submit]').attributes('disabled')).toBeDefined()
  })
})
