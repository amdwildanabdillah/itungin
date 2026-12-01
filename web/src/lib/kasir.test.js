import { describe, expect, it } from 'vitest'
import { pesanNamaKasir, pesanPinBaru, pinLemah } from './kasir'

describe('pinLemah', () => {
  it('angka sama dan berurutan naik atau turun', () => {
    for (const p of ['111111', '000000', '123456', '234567', '654321', '987654']) expect(pinLemah(p)).toBe(true)
  })
  it('PIN biasa bukan lemah', () => {
    for (const p of ['482916', '121212', '123457', '100000', '135792']) expect(pinLemah(p)).toBe(false)
  })
})

describe('pesanPinBaru', () => {
  it('format dan PIN lemah', () => {
    expect(pesanPinBaru('482916')).toBe('')
    expect(pesanPinBaru('4829')).toBe('PIN harus 6 angka')
    expect(pesanPinBaru('48291a')).toBe('PIN harus 6 angka')
    expect(pesanPinBaru('111111')).toMatch(/mudah ditebak/)
  })
  it('mode demo melewati aturan PIN lemah tetapi tetap meminta 6 angka', () => {
    expect(pesanPinBaru('111111', undefined, true)).toBe('')
    expect(pesanPinBaru('1111', undefined, true)).toBe('PIN harus 6 angka')
  })
  it('PIN ulang harus sama', () => {
    expect(pesanPinBaru('482916', '482916')).toBe('')
    expect(pesanPinBaru('482916', '482917')).toBe('Kedua PIN tidak sama')
  })
})

describe('pesanNamaKasir', () => {
  it('wajib, dibatasi, dan "Pemilik" dicadangkan', () => {
    expect(pesanNamaKasir('Rina')).toBe('')
    expect(pesanNamaKasir('  ')).toBe('Nama wajib diisi')
    expect(pesanNamaKasir('x'.repeat(31))).toMatch(/Maksimal 30/)
    expect(pesanNamaKasir('PEMILIK')).toMatch(/dicadangkan/)
  })
  it('nama tidak boleh sama dengan kasir lain (tanpa memedulikan huruf besar kecil)', () => {
    expect(pesanNamaKasir(' rina ', ['Budi', 'Rina'])).toBe('Nama sudah dipakai kasir lain')
    expect(pesanNamaKasir('Rini', ['Budi', 'Rina'])).toBe('')
  })
})
