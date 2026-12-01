import { describe, expect, it } from 'vitest'
import { ringkasRiwayat } from './riwayat'
import { saringKelola } from './barang'

describe('ringkasRiwayat', () => {
  it('transaksi batal tidak masuk total', () => {
    const r = ringkasRiwayat([
      { status: 'selesai', total: 10000 },
      { status: 'batal', total: 99999 },
      { status: 'selesai', total: 2500 },
    ])
    expect(r).toEqual({ selesai: 2, batal: 1, total: 12500 })
  })
  it('kosong', () => {
    expect(ringkasRiwayat([])).toEqual({ selesai: 0, batal: 0, total: 0 })
  })
})

describe('saringKelola', () => {
  const b = (nama, stok, aktif = true, batas_minimum = 5) => ({ nama, stok, aktif, batas_minimum })
  const daftar = [b('A', 20), b('B', 3), b('C', 0), b('D', 50, false), b('E', -1)]
  const nama = (f, k = '') => saringKelola(daftar, k, f).map((x) => x.nama)
  it('semua = aktif saja', () => expect(nama('semua')).toEqual(['A', 'B', 'C', 'E']))
  it('menipis, habis (termasuk minus), nonaktif', () => {
    expect(nama('menipis')).toEqual(['B'])
    expect(nama('habis')).toEqual(['C', 'E'])
    expect(nama('nonaktif')).toEqual(['D'])
  })
  it('pencarian digabung dengan filter', () => {
    expect(nama('semua', ' a ')).toEqual(['A'])
    expect(nama('nonaktif', 'a')).toEqual([])
  })
})
