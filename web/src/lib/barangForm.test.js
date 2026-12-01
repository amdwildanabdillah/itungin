import { describe, expect, it } from 'vitest'
import { SATUAN_BAWAAN, bacaAngka, formKosong, keData, pratinjauStok, validasiBarang, validasiMasuk } from './barangForm'

const sah = () => ({ nama: ' Teh  Botol ', kategori: 'Minuman', satuan: 'botol', harga_jual: '5000', harga_modal: '3800', stok: '30', batas_minimum: '6' })

describe('bacaAngka', () => {
  it('hanya digit', () => {
    expect(bacaAngka('12500')).toBe(12500)
    expect(bacaAngka(' 7 ')).toBe(7)
    for (const x of ['', '1.5', '1,5', '-3', 'abc', '12 500', null]) expect(bacaAngka(x)).toBeNull()
  })
})

describe('validasiBarang', () => {
  it('formulir sah tanpa galat', () => {
    expect(validasiBarang(sah())).toEqual({})
  })
  it('formulir kosong bawaan: satuan sudah pcs', () => {
    expect(formKosong().satuan).toBe(SATUAN_BAWAAN)
    expect(SATUAN_BAWAAN).toBe('pcs')
  })
  it('barang baru: yang wajib hanya nama dan harga jual', () => {
    const g = validasiBarang(formKosong(), true)
    expect(Object.keys(g).sort()).toEqual(['harga_jual', 'nama'])
    expect(validasiBarang({ ...formKosong(), nama: 'Permen', harga_jual: '500' }, true)).toEqual({})
  })
  it('barang baru: satuan, modal, stok, batas yang dikosongkan tetap sah', () => {
    const f = { ...formKosong(), nama: 'Permen', harga_jual: '500', satuan: '', harga_modal: '', stok: '', batas_minimum: '' }
    expect(validasiBarang(f, true)).toEqual({})
  })
  it('barang baru: isi yang salah format tetap ditolak walau kolomnya opsional', () => {
    const f = { ...formKosong(), nama: 'Permen', harga_jual: '500' }
    expect(validasiBarang({ ...f, harga_modal: '1.5' }, true).harga_modal).toBeTruthy()
    expect(validasiBarang({ ...f, stok: '-2' }, true).stok).toBeTruthy()
    expect(validasiBarang({ ...f, satuan: 'x'.repeat(21) }, true).satuan).toBeTruthy()
  })
  it('barang yang sudah ada: semua kolom tetap wajib', () => {
    const g = validasiBarang({ nama: 'A', kategori: '', satuan: '', harga_jual: '', harga_modal: '', stok: '', batas_minimum: '' })
    expect(Object.keys(g).sort()).toEqual(['batas_minimum', 'harga_jual', 'harga_modal', 'satuan', 'stok'])
  })
  it('menolak desimal, negatif, dan angka terlalu besar', () => {
    expect(validasiBarang({ ...sah(), harga_jual: '1.5' }).harga_jual).toBeTruthy()
    expect(validasiBarang({ ...sah(), stok: '-1' }).stok).toBeTruthy()
    expect(validasiBarang({ ...sah(), harga_modal: '99999999999' }).harga_modal).toBeTruthy()
  })
  it('batas panjang teks', () => {
    expect(validasiBarang({ ...sah(), nama: 'a'.repeat(101) }).nama).toBeTruthy()
    expect(validasiBarang({ ...sah(), satuan: 'b'.repeat(21) }).satuan).toBeTruthy()
  })
})

describe('keData', () => {
  it('merapikan teks dan mengubah angka jadi bilangan bulat', () => {
    const d = keData({ id: 'x', form: sah(), aktif: true })
    expect(d).toMatchObject({ nama: 'Teh Botol', harga_jual: 5000, harga_modal: 3800, stok: 30, batas_minimum: 6, aktif: true })
    expect('stokLama' in d).toBe(false)
  })
  it('barang baru: kolom kosong menjadi bawaan (pcs, modal/stok/batas 0)', () => {
    const f = { ...formKosong(), nama: ' Permen ', harga_jual: '500', satuan: '', harga_modal: '', stok: '', batas_minimum: '' }
    expect(keData({ id: 'x', form: f, aktif: true, baru: true })).toMatchObject({
      nama: 'Permen', satuan: 'pcs', harga_jual: 500, harga_modal: 0, stok: 0, batas_minimum: 0,
    })
  })
  it('barang baru: nilai yang diisi tidak ditimpa bawaan', () => {
    expect(keData({ id: 'x', form: sah(), aktif: true, baru: true })).toMatchObject({ satuan: 'botol', harga_modal: 3800, stok: 30 })
  })
  it('menyertakan stokLama bila diberikan (barang yang sudah ada)', () => {
    expect(keData({ id: 'x', form: sah(), aktif: true, stokLama: 12 }).stokLama).toBe(12)
  })
})

describe('validasiMasuk / pratinjauStok', () => {
  it('jumlah minimal 1 dan modal wajib', () => {
    expect(validasiMasuk({ jumlah: '5', harga_modal: '1000' })).toEqual({})
    expect(validasiMasuk({ jumlah: '0', harga_modal: '1000' }).jumlah).toBeTruthy()
    expect(validasiMasuk({ jumlah: '', harga_modal: '' })).toHaveProperty('harga_modal')
  })
  it('pratinjau stok baru atau null', () => {
    expect(pratinjauStok(4, '20')).toBe(24)
    expect(pratinjauStok(4, '0')).toBeNull()
    expect(pratinjauStok(4, 'x')).toBeNull()
  })
})
