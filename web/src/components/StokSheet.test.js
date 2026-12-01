// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const jawab = vi.hoisted(() => ({ r: null }))
vi.mock('../lib/api', () => ({ panggil: vi.fn(async () => jawab.r), aturPemantau: () => {} }))

import TambahStok from './TambahStok.vue'
import KoreksiStok from './KoreksiStok.vue'
import { panggil } from '../lib/api'
import { useAuthStore } from '../stores/auth'

const barang = { id: 'a1', nama: 'Kopi Sachet', satuan: 'sachet', stok: 10, harga_modal: 1200 }
let w
const pasang = (komponen, props = { barang }) => {
  const pinia = createPinia()
  setActivePinia(pinia)
  Object.assign(useAuthStore(), { token: 't', peran: 'pemilik', id: 'pemilik', nama: 'P' })
  w = mount(komponen, { props, attachTo: document.body, global: { plugins: [pinia] } })
}
const kolom = (label) => {
  const l = [...document.body.querySelectorAll('label')].find((x) => x.textContent.trim().startsWith(label))
  return document.body.querySelector(`#${l.getAttribute('for')}`)
}
const ketik = async (label, nilai) => {
  const el = kolom(label)
  el.value = nilai
  el.dispatchEvent(new Event('input', { bubbles: true }))
  await flushPromises()
}
const tombol = (t) => [...document.body.querySelectorAll('button')].find((b) => b.textContent.trim() === t)
beforeEach(() => {
  panggil.mockClear()
  jawab.r = { ok: true, data: { stok: 15, harga_modal: 1200, entri: {} } }
})
afterEach(() => {
  w?.unmount()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('lembar + Stok', () => {
  it('menampilkan stok sekarang dan pratinjau stok jadi', async () => {
    pasang(TambahStok)
    await flushPromises()
    expect(document.body.textContent).toContain('Stok sekarang 10 sachet')
    await ketik('Jumlah yang ditambahkan', '5')
    expect(document.body.textContent).toContain('Stok jadi 15')
  })
  it('jumlah kosong atau nol: pesan di bawah kolom dan tidak ada permintaan', async () => {
    pasang(TambahStok)
    await flushPromises()
    tombol('Simpan').click()
    await flushPromises()
    expect(panggil).not.toHaveBeenCalled()
    await ketik('Jumlah yang ditambahkan', '0')
    tombol('Simpan').click()
    await flushPromises()
    expect(panggil).not.toHaveBeenCalled()
    expect(document.body.textContent).toMatch(/minimal 1|wajib/i)
  })
  it('simpan: barangMasuk dengan harga modal yang sama, lalu memberi kabar stok baru', async () => {
    pasang(TambahStok)
    await flushPromises()
    await ketik('Jumlah yang ditambahkan', '5')
    tombol('Simpan').click()
    await flushPromises()
    const [aksi, data, token] = panggil.mock.calls[0]
    expect(aksi).toBe('barangMasuk')
    expect(data).toMatchObject({ id_barang: 'a1', jumlah: 5, harga_modal: 1200 })
    expect(data.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(token).toBe('t')
    expect(w.emitted('tersimpan')[0][0]).toEqual({ id: 'a1', nama: 'Kopi Sachet', stok: 15, harga_modal: 1200 })
  })
  it('gagal lalu Coba lagi memakai id yang sama (tidak tercatat dua kali)', async () => {
    pasang(TambahStok)
    await flushPromises()
    await ketik('Jumlah yang ditambahkan', '5')
    jawab.r = { ok: false, galat: 'Server sibuk. Coba lagi.', data: null }
    tombol('Simpan').click()
    await flushPromises()
    expect(document.body.textContent).toContain('Server sibuk')
    jawab.r = { ok: true, data: { stok: 15, harga_modal: 1200 } }
    tombol('Coba lagi').click()
    await flushPromises()
    expect(panggil.mock.calls[1][1].id).toBe(panggil.mock.calls[0][1].id)
  })
})

describe('lembar Koreksi stok', () => {
  beforeEach(() => (jawab.r = { ok: true, data: { stok: 7, entri: {} } }))
  it('alasan wajib: tanpa alasan tidak ada permintaan dan pesan tampil', async () => {
    pasang(KoreksiStok)
    await flushPromises()
    await ketik('Stok yang benar', '7')
    tombol('Simpan koreksi').click()
    await flushPromises()
    expect(panggil).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('Isi alasan koreksi')
  })
  it('menampilkan selisih bertanda dan mengirim koreksiStok dengan stok lama dan alasan', async () => {
    pasang(KoreksiStok)
    await flushPromises()
    await ketik('Stok yang benar', '7')
    expect(document.body.textContent).toContain('Selisih -3')
    await ketik('Alasan koreksi', 'Hitung fisik, 3 rusak')
    tombol('Simpan koreksi').click()
    await flushPromises()
    const [aksi, data] = panggil.mock.calls[0]
    expect(aksi).toBe('koreksiStok')
    expect(data).toMatchObject({ id_barang: 'a1', stok_lama: 10, stok_baru: 7, alasan: 'Hitung fisik, 3 rusak' })
    expect(w.emitted('tersimpan')[0][0]).toEqual({ id: 'a1', nama: 'Kopi Sachet', stok: 7 })
  })
  it('stok di server sudah berubah: pesan dan tombol Muat ulang', async () => {
    pasang(KoreksiStok)
    await flushPromises()
    await ketik('Stok yang benar', '7')
    await ketik('Alasan koreksi', 'Hitung fisik')
    jawab.r = { ok: false, galat: 'Stok sudah berubah jadi 8. Muat ulang lalu coba lagi.', data: { stokSekarang: 8 } }
    tombol('Simpan koreksi').click()
    await flushPromises()
    expect(document.body.textContent).toContain('Stok sudah berubah jadi 8')
    tombol('Muat ulang').click()
    expect(w.emitted('muatUlang')).toBeTruthy()
  })
  it('stok yang sama dengan sekarang ditolak di layar', async () => {
    pasang(KoreksiStok)
    await flushPromises()
    await ketik('Alasan koreksi', 'Hitung fisik')
    tombol('Simpan koreksi').click()
    await flushPromises()
    expect(panggil).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('Sama dengan stok sekarang')
  })
})
