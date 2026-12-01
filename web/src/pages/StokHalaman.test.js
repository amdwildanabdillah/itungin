// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const BARANG = [
  { id: 'a1', nama: 'Kopi Sachet', kategori: 'Minuman', satuan: 'sachet', harga_jual: 1500, harga_modal: 1200, stok: 10, batas_minimum: 2, aktif: true },
  { id: 'a2', nama: 'Teh Botol', kategori: 'Minuman', satuan: 'botol', harga_jual: 5000, harga_modal: 3800, stok: 4, batas_minimum: 2, aktif: true },
  { id: 'a3', nama: 'Gula Pasir', kategori: 'Sembako', satuan: 'kg', harga_jual: 17000, harga_modal: 15500, stok: 8, batas_minimum: 2, aktif: true },
]
const hasil = vi.hoisted(() => ({ masuk: (d) => ({ ok: true, data: { stok: 99, harga_modal: d.harga_modal } }) }))
vi.mock('vue-router', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), useRoute: () => ({ query: {} }) }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi, data) => {
    if (aksi === 'ambilBarang') return { ok: true, data: { barang: BARANG.map((b) => ({ ...b })) } }
    if (aksi === 'riwayatBarangMasuk')
      return { ok: true, data: { entri: [
        { id: 'r1', waktu: '2026-11-30T10:00:00+07:00', id_barang: 'a1', nama_barang: 'Kopi Sachet', jumlah: -3, harga_modal: 1200, oleh: 'pemilik', jenis: 'koreksi', alasan: 'Hitung fisik', stok_sebelum: 13, stok_sesudah: 10 },
        { id: 'r2', waktu: '2026-11-30T09:00:00+07:00', id_barang: 'a2', nama_barang: 'Teh Botol', jumlah: 5, harga_modal: 3800, oleh: 'pemilik', jenis: 'masuk', alasan: '', stok_sebelum: 0, stok_sesudah: 5 },
      ] } }
    if (aksi === 'barangMasuk') return hasil.masuk(data)
    return { ok: true, data: {} }
  }),
  aturPemantau: () => {},
}))

import Barang from './Barang.vue'
import BarangMasuk from './BarangMasuk.vue'
import { panggil } from '../lib/api'
import { useAuthStore } from '../stores/auth'

let w
beforeEach(() => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  panggil.mockClear()
  hasil.masuk = (d) => ({ ok: true, data: { stok: 99, harga_modal: d.harga_modal } })
  localStorage.setItem('kp_tur_selesai', '1')
})
afterEach(() => {
  w?.unmount()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
  localStorage.clear()
})
const pasang = async (halaman) => {
  const pinia = createPinia()
  setActivePinia(pinia)
  Object.assign(useAuthStore(), { token: 't', peran: 'pemilik', id: 'pemilik', nama: 'P' })
  w = mount(halaman, { attachTo: document.body, global: { plugins: [pinia], stubs: { RouterLink: true, PitaStatus: true, PitaDemo: true, TurPemilik: true } } })
  await flushPromises()
}
const ketikDi = async (el, nilai) => {
  el.value = nilai
  el.dispatchEvent(new Event('input', { bubbles: true }))
  await flushPromises()
}
const tombolTeks = (t) => [...document.body.querySelectorAll('button')].find((b) => b.textContent.trim() === t)

describe('halaman Barang: + Stok dan Koreksi stok', () => {
  it('tiap barang punya tombol "+ Stok" terpisah dari baris yang membuka formulir', async () => {
    await pasang(Barang)
    for (const b of BARANG) expect(document.body.querySelector(`button[aria-label="Tambah stok ${b.nama}"]`), b.nama).toBeTruthy()
    // tombol tidak bersarang di dalam tombol lain
    expect(document.body.querySelectorAll('button button').length).toBe(0)
  })
  it('"+ Stok" membuka lembar kecil berisi kolom jumlah angka; Simpan mengirim barangMasuk dan stok di daftar ikut berubah', async () => {
    await pasang(Barang)
    document.body.querySelector('button[aria-label="Tambah stok Teh Botol"]').click()
    await flushPromises()
    expect(document.body.textContent).toContain('+ Stok: Teh Botol')
    const kolom = document.body.querySelector('input[inputmode="numeric"]')
    expect(kolom).toBeTruthy()
    await ketikDi(kolom, '95a')
    expect(kolom.value).toBe('95') // hanya angka (aturan masukan)
    tombolTeks('Simpan').click()
    await flushPromises()
    const kirim = panggil.mock.calls.find((c) => c[0] === 'barangMasuk')
    expect(kirim[1]).toMatchObject({ id_barang: 'a2', jumlah: 95, harga_modal: 3800 })
    expect(document.body.textContent).toContain('Teh Botol: stok jadi 99')
  })
  it('formulir barang yang ada: stok hanya terbaca dengan tombol "Koreksi stok" yang membuka lembar koreksi', async () => {
    await pasang(Barang)
    ;[...document.body.querySelectorAll('button')].find((b) => b.getAttribute('aria-label')?.startsWith('Kopi Sachet')).click()
    await flushPromises()
    expect(document.body.querySelector('[data-testid=stok-terbaca]').textContent).toContain('10 sachet')
    expect(document.body.textContent).not.toContain('Mengubah angka ini dicatat sebagai koreksi stok')
    tombolTeks('Koreksi stok').click()
    await flushPromises()
    expect(document.body.textContent).toContain('Koreksi stok: Kopi Sachet')
    expect(document.body.textContent).toContain('Alasan koreksi (wajib)')
  })
  it('barang baru tetap memakai kolom Stok awal', async () => {
    await pasang(Barang)
    tombolTeks('Tambah barang pertama')?.click()
    ;[...document.body.querySelectorAll('button')].find((b) => /^\s*Tambah\s*$/.test(b.textContent))?.click()
    await flushPromises()
    expect(document.body.textContent).toContain('Stok awal')
  })
})

describe('halaman Barang masuk: pilih dari daftar, banyak sekaligus', () => {
  it('daftar barang bisa dicari lalu dipilih, tanpa mengetik nama lengkap', async () => {
    await pasang(BarangMasuk)
    expect([...document.body.querySelectorAll('ul[aria-label="Daftar barang"] button')].map((b) => b.textContent)).toHaveLength(3)
    await ketikDi(document.body.querySelector('input[type=search]'), 'kop')
    const cocok = [...document.body.querySelectorAll('ul[aria-label="Daftar barang"] button')]
    expect(cocok).toHaveLength(1)
    expect(cocok[0].textContent).toContain('Kopi Sachet')
  })
  it('barang yang dipilih pindah ke daftar masuk (modal terisi harga terakhir) dan hilang dari saran', async () => {
    await pasang(BarangMasuk)
    ;[...document.body.querySelectorAll('ul[aria-label="Daftar barang"] button')].find((b) => b.textContent.includes('Teh Botol')).click()
    await flushPromises()
    expect(document.body.textContent).toContain('Yang masuk (1)')
    expect(document.body.textContent).not.toMatch(/ul.*Teh Botol.*stok 4/)
    const modal = [...document.body.querySelectorAll('input')].find((i) => i.value === 'Rp3.800' || i.value === '3800' || i.value === '3.800')
    expect(modal).toBeTruthy()
    expect([...document.body.querySelectorAll('ul[aria-label="Daftar barang"] button')].some((b) => b.textContent.includes('Teh Botol'))).toBe(false)
  })
  it('dua barang sekaligus: dua permintaan dengan id berbeda; semua sukses mengosongkan daftar', async () => {
    await pasang(BarangMasuk)
    for (const nama of ['Kopi Sachet', 'Gula Pasir'])
      [...document.body.querySelectorAll('ul[aria-label="Daftar barang"] button')].find((b) => b.textContent.includes(nama)).click(), await flushPromises()
    const jumlah = [...document.body.querySelectorAll('fieldset input[inputmode="numeric"]')].filter((i) => i.closest('div').querySelector('label')?.textContent.startsWith('Jumlah'))
    expect(jumlah).toHaveLength(2)
    await ketikDi(jumlah[0], '5')
    await ketikDi(jumlah[1], '3')
    tombolTeks('Simpan semua (2)').click()
    await flushPromises()
    const kirim = panggil.mock.calls.filter((c) => c[0] === 'barangMasuk').map((c) => c[1])
    expect(kirim).toHaveLength(2)
    expect(kirim[0].id).not.toBe(kirim[1].id)
    expect(kirim.map((k) => k.jumlah).sort()).toEqual([3, 5])
    expect(document.body.textContent).toContain('2 barang disimpan')
    expect(document.body.textContent).not.toContain('Yang masuk (')
  })
  it('sebagian gagal: yang gagal tetap ada dengan pesannya dan dikirim ulang dengan id yang sama', async () => {
    await pasang(BarangMasuk)
    for (const nama of ['Kopi Sachet', 'Gula Pasir'])
      [...document.body.querySelectorAll('ul[aria-label="Daftar barang"] button')].find((b) => b.textContent.includes(nama)).click(), await flushPromises()
    const isi = () => [...document.body.querySelectorAll('fieldset input[inputmode="numeric"]')].filter((i) => i.closest('div').querySelector('label')?.textContent.startsWith('Jumlah'))
    await ketikDi(isi()[0], '5')
    await ketikDi(isi()[1], '3')
    hasil.masuk = (d) => (d.id_barang === 'a3' ? { ok: false, galat: 'Server sibuk. Coba lagi.', data: null } : { ok: true, data: { stok: 15, harga_modal: d.harga_modal } })
    tombolTeks('Simpan semua (2)').click()
    await flushPromises()
    expect(document.body.textContent).toContain('Yang masuk (1)')
    expect(document.body.textContent).toContain('Gula Pasir')
    expect(document.body.textContent).toContain('Server sibuk')
    const idGagal = panggil.mock.calls.filter((c) => c[0] === 'barangMasuk').find((c) => c[1].id_barang === 'a3')[1].id
    hasil.masuk = (d) => ({ ok: true, data: { stok: 11, harga_modal: d.harga_modal } })
    tombolTeks('Coba lagi').click()
    await flushPromises()
    const ulang = panggil.mock.calls.filter((c) => c[0] === 'barangMasuk' && c[1].id_barang === 'a3')
    expect(ulang).toHaveLength(2)
    expect(ulang[1][1].id).toBe(idGagal)
  })
  it('baris dengan jumlah kosong: tidak ada permintaan sama sekali', async () => {
    await pasang(BarangMasuk)
    ;[...document.body.querySelectorAll('ul[aria-label="Daftar barang"] button')][0].click()
    await flushPromises()
    tombolTeks('Simpan').click()
    await flushPromises()
    expect(panggil.mock.calls.some((c) => c[0] === 'barangMasuk')).toBe(false)
    expect(document.body.textContent).toMatch(/Jumlah wajib diisi|minimal 1/)
  })
  it('riwayat memuat barang masuk dan koreksi dengan alasan serta stok sebelum dan sesudah', async () => {
    await pasang(BarangMasuk)
    const t = document.body.textContent
    expect(t).toContain('Koreksi stok')
    expect(t).toContain('Alasan: Hitung fisik')
    expect(t).toContain('stok 13 → 10')
    expect(t).toContain('-3')
    expect(t).toContain('Barang masuk')
    expect(t).toContain('+5')
  })
})
