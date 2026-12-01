import { describe, expect, it } from 'vitest'
import { daftarKategori, indeksWarna, inisial, saring, statusStok } from './barang'

const b = (nama, kategori, stok, batas_minimum = 5) => ({ nama, kategori, stok, batas_minimum })

describe('statusStok', () => {
  it('habis, menipis, normal', () => {
    expect(statusStok(b('a', 'x', 0))).toBe('habis')
    expect(statusStok(b('a', 'x', -2))).toBe('habis')
    expect(statusStok(b('a', 'x', 5))).toBe('menipis')
    expect(statusStok(b('a', 'x', 6))).toBe('normal')
  })
})

describe('saring / daftarKategori', () => {
  const daftar = [b('Mi Goreng', 'Makanan', 9), b('Teh Botol', 'Minuman', 9), b('Roti', '', 9)]
  it('mencari tanpa membedakan huruf besar kecil', () => {
    expect(saring(daftar, ' mi ', '').map((x) => x.nama)).toEqual(['Mi Goreng'])
  })
  it('menyaring kategori dan menggabung dengan pencarian', () => {
    expect(saring(daftar, '', 'Minuman').map((x) => x.nama)).toEqual(['Teh Botol'])
    expect(saring(daftar, 'roti', 'Minuman')).toEqual([])
  })
  it('kategori unik, tanpa yang kosong, terurut', () => {
    expect(daftarKategori(daftar)).toEqual(['Makanan', 'Minuman'])
  })
})

describe('inisial / indeksWarna', () => {
  it('huruf awal kapital', () => {
    expect(inisial('teh botol')).toBe('T')
    expect(inisial('')).toBe('?')
  })
  it('indeks tetap dan dalam rentang', () => {
    expect(indeksWarna('Roti', 5)).toBe(indeksWarna('Roti', 5))
    for (const n of ['a', 'Roti', 'Susu Kental Manis']) {
      const i = indeksWarna(n, 5)
      expect(i).toBeGreaterThanOrEqual(0)
      expect(i).toBeLessThan(5)
    }
  })
})
