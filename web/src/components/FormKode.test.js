// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('vue-router', () => ({ useRouter: () => ({ replace: vi.fn() }) }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi, data) => {
    if (aksi === 'simpanBarang') return { ok: true, data: { barang: { ...data, kode: data.kode || [] }, baru: true } }
    if (aksi === 'kaitkanKode') return { ok: true, data: { barang: { id: data.id_barang, kode: ['AAA111', data.kode] } } }
    if (aksi === 'lepasKode') return { ok: true, data: { barang: { id: data.id_barang, kode: [] } } }
    return { ok: true, data: {} }
  }),
  aturPemantau: () => {},
}))
import FormBarang from './FormBarang.vue'
import { panggil } from '../lib/api'
import { useAuthStore } from '../stores/auth'

let w
beforeEach(() => panggil.mockClear())
afterEach(() => w?.unmount())
const pasang = (props) => {
  const pinia = createPinia()
  setActivePinia(pinia)
  Object.assign(useAuthStore(), { token: 't', peran: 'pemilik' })
  w = mount(FormBarang, { props, global: { plugins: [pinia] } })
}
const ketik = async (el, v) => { el.setValue(v); await flushPromises() }
const lama = { id: 'a1', nama: 'Kopi', kategori: '', satuan: 'pcs', harga_jual: 1500, harga_modal: 1000, stok: 5, batas_minimum: 1, aktif: true, kode: ['AAA111'] }

describe('FormBarang: kode', () => {
  it('barang baru: kode yang ditambah ikut terkirim saat disimpan, kode kembar ditolak di layar', async () => {
    pasang({})
    const kolom = w.find('[data-testid=kolom-kode] input')
    await ketik(kolom, 'BARU-001')
    await kolom.trigger('keydown.enter')
    await ketik(kolom, 'baru-001')
    await kolom.trigger('keydown.enter')
    expect(w.find('[data-testid=kolom-kode]').text()).toContain('sudah ada')
    await w.findAll('input')[0].setValue('Barang Baru')
    await w.find('input[inputmode=numeric]').setValue('2500')
    await w.find('form').trigger('submit')
    await flushPromises()
    const kirim = panggil.mock.calls.find((c) => c[0] === 'simpanBarang')
    expect(kirim[1].kode).toEqual(['BARU-001'])
  })
  it('Enter di kolom kode tidak menyimpan formulir', async () => {
    pasang({})
    const kolom = w.find('[data-testid=kolom-kode] input')
    await ketik(kolom, 'ABC123')
    await kolom.trigger('keydown.enter')
    expect(panggil.mock.calls.some((c) => c[0] === 'simpanBarang')).toBe(false)
  })
  it('barang lama: tambah memanggil kaitkanKode, lepas memanggil lepasKode, dan simpanBarang tidak membawa kode', async () => {
    pasang({ barang: lama })
    const kolom = w.find('[data-testid=kolom-kode] input')
    await ketik(kolom, 'BBB222')
    await kolom.trigger('keydown.enter')
    await flushPromises()
    expect(panggil).toHaveBeenCalledWith('kaitkanKode', { id_barang: 'a1', kode: 'BBB222' }, 't')
    expect(w.emitted('kodeBerubah')[0][0].kode).toEqual(['AAA111', 'BBB222'])
    await w.find('button[aria-label="Lepas kode AAA111"]').trigger('click')
    await flushPromises()
    expect(panggil).toHaveBeenCalledWith('lepasKode', { id_barang: 'a1', kode: 'AAA111' }, 't')
    await w.find('form').trigger('submit')
    await flushPromises()
    const kirim = panggil.mock.calls.find((c) => c[0] === 'simpanBarang')
    expect('kode' in kirim[1]).toBe(false)
  })
})
