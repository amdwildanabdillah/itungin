// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const BARANG = [
  { id: 'a1', nama: 'Kopi Sachet', kategori: 'Minuman', satuan: 'sachet', harga_jual: 1500, harga_modal: 1200, stok: 10, batas_minimum: 2, aktif: true, kode: ['KOPI-1'] },
  { id: 'a2', nama: 'Teh Botol', kategori: 'Minuman', satuan: 'botol', harga_jual: 5000, harga_modal: 3800, stok: 4, batas_minimum: 2, aktif: true, kode: [] },
]
const hasil = vi.hoisted(() => ({ impor: (d) => ({ ok: true, data: { hasil: d.baris.map((b) => ({ no: b.no, status: b.baru ? 'baru' : 'diperbarui' })) } }) }))
vi.mock('vue-router', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi, data) => {
    if (aksi === 'ambilBarang') return { ok: true, data: { barang: BARANG.map((b) => ({ ...b })) } }
    if (aksi === 'impor') return hasil.impor(data)
    return { ok: true, data: {} }
  }),
  aturPemantau: () => {},
}))
const unduh = vi.hoisted(() => vi.fn())
vi.mock('../lib/csv', async (asli) => ({ ...(await asli()), unduhTeks: unduh }))

import ImporBarang from './ImporBarang.vue'
import { panggil } from '../lib/api'
import { useAuthStore } from '../stores/auth'
import { useKoneksiStore } from '../stores/koneksi'

let w
beforeEach(() => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  panggil.mockClear()
  unduh.mockClear()
  hasil.impor = (d) => ({ ok: true, data: { hasil: d.baris.map((b) => ({ no: b.no, status: b.baru ? 'baru' : 'diperbarui' })) } })
  localStorage.setItem('kp_tur_selesai', '1')
})
afterEach(() => {
  w?.unmount()
  document.body.innerHTML = ''
  localStorage.clear()
})
const pasang = async () => {
  const pinia = createPinia()
  setActivePinia(pinia)
  Object.assign(useAuthStore(), { token: 't', peran: 'pemilik', id: 'pemilik', nama: 'P' })
  w = mount(ImporBarang, { attachTo: document.body, global: { plugins: [pinia], stubs: { RouterLink: true, PitaStatus: true, PitaDemo: true, TurPemilik: true } } })
  await flushPromises()
}
const teksTombol = (t) => w.findAll('button').find((b) => b.text().includes(t))
async function unggah(isi, nama = 'barang.csv') {
  await teksTombol('Lanjut: pilih berkas').trigger('click')
  const input = w.find('input[type=file]')
  const berkas = new File([isi], nama, { type: 'text/csv' })
  Object.defineProperty(input.element, 'files', { value: [berkas], configurable: true })
  await input.trigger('change')
  await new Promise((r) => setTimeout(r, 20))
  await flushPromises()
}
const CSV = 'nama;satuan;harga_jual;harga_modal;stok_awal\nRoti;pcs;3.000;2.000;10\nKopi Sachet;sachet;1.800;1.200;\nTeh Botol;botol;5.000;3.800;\nRusak;pcs;abc;1;\n'

describe('Impor CSV (wizard)', () => {
  it('empat langkah: jenis, berkas, pratinjau dengan ringkasan, lalu simpan hanya baris yang sah', async () => {
    await pasang()
    expect(w.text()).toContain('Apa yang mau diimpor?')
    await unggah(CSV)
    expect(w.text()).toContain('4 baris diperiksa')
    for (const [s, n] of [['baru', 1], ['diperbarui', 1], ['sama', 1], ['bermasalah', 1]]) {
      expect(w.find(`[data-status=${s}]`).text()).toContain(String(n))
    }
    expect(w.text()).toContain('Harga jual: angka tidak dikenal') // alasan baris bermasalah
    expect(panggil.mock.calls.some((c) => c[0] === 'impor')).toBe(false) // pratinjau tidak menyimpan apa pun
    await w.find('[data-uji=simpan]').trigger('click')
    await flushPromises()
    const kirim = panggil.mock.calls.filter((c) => c[0] === 'impor')
    expect(kirim.length).toBe(1)
    expect(kirim[0][1]).toMatchObject({ jenis: 'barang', berkas: 'barang.csv' })
    expect(kirim[0][1].baris.map((b) => b.nama)).toEqual(['Roti', 'Kopi Sachet']) // sama dan bermasalah tidak dikirim
    expect(kirim[0][2]).toBe('t')
    expect(w.text()).toContain('Selesai')
    expect(w.find('[data-hasil=baru]').text()).toBe('1')
    expect(w.find('[data-hasil=diperbarui]').text()).toBe('1')
    expect(w.find('[data-hasil=bermasalah]').text()).toBe('1')
  })

  it('berkas rusak: kolom wajib hilang ditampilkan dan tidak pindah langkah', async () => {
    await pasang()
    await unggah('nama;satuan\nA;pcs\n')
    expect(w.find('[role=alert]').text()).toMatch(/harga_jual, harga_modal/)
    expect(w.text()).not.toContain('baris diperiksa')
  })

  it('impor Stok mewajibkan alasan sebelum tombol simpan aktif', async () => {
    await pasang()
    await w.findAll('[role=radio]')[1].trigger('click')
    await unggah('nama;stok_baru\nTeh Botol;9\n')
    const simpan = w.find('[data-uji=simpan]')
    expect(simpan.attributes('disabled')).toBeDefined()
    await w.find('[data-uji=alasan]').setValue('Hitung fisik akhir bulan')
    expect(w.find('[data-uji=simpan]').attributes('disabled')).toBeUndefined()
    await w.find('[data-uji=simpan]').trigger('click')
    await flushPromises()
    const d = panggil.mock.calls.find((c) => c[0] === 'impor')[1]
    expect(d).toMatchObject({ jenis: 'stok', alasan: 'Hitung fisik akhir bulan' })
    expect(d.baris[0]).toMatchObject({ id_barang: 'a2', stok_lama: 4, stok_baru: 9 })
  })

  it('offline: simpan dinonaktifkan dengan penjelasan', async () => {
    await pasang()
    await unggah(CSV)
    useKoneksiStore().perangkatOnline = false
    await flushPromises()
    expect(w.find('[data-uji=simpan]').attributes('disabled')).toBeDefined()
    expect(w.text()).toContain('Butuh koneksi untuk menyimpan')
  })

  it('potongan gagal: sisa ditampilkan dan bisa dicoba lagi tanpa menggandakan', async () => {
    await pasang()
    let n = 0
    hasil.impor = (d) => (++n <= 3 ? { ok: false, jaringan: true, galat: 'Tidak ada koneksi. Coba lagi.' } : { ok: true, data: { hasil: d.baris.map((b) => ({ no: b.no, status: 'baru' })) } })
    await unggah(CSV)
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    try {
      const tekan = w.find('[data-uji=simpan]').trigger('click')
      await vi.runAllTimersAsync()
      await tekan
      await flushPromises()
    } finally {
      vi.useRealTimers()
    }
    expect(w.text()).toContain('2 baris belum tersimpan')
    await w.find('[data-uji=lanjut]').trigger('click')
    await flushPromises()
    expect(w.text()).not.toContain('belum tersimpan')
    const idKirim = panggil.mock.calls.filter((c) => c[0] === 'impor').map((c) => c[1].baris.map((b) => b.id).join())
    expect(new Set(idKirim).size).toBe(1) // tiap percobaan membawa id yang sama
  })

  it('baris bermasalah bisa diunduh sebagai CSV', async () => {
    await pasang()
    await unggah(CSV)
    await w.find('[data-uji=unduh-bermasalah]').trigger('click')
    expect(unduh).toHaveBeenCalledTimes(1)
    expect(unduh.mock.calls[0][0]).toBe('baris-bermasalah-barang.csv')
    expect(unduh.mock.calls[0][1]).toContain('alasan_bermasalah')
    expect(unduh.mock.calls[0][1]).toContain('Rusak')
  })
})
