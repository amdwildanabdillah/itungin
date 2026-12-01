import { describe, expect, it } from 'vitest'
import { KERTAS, TATA_LETAK, bagiLembar, jumlahLembar, kodeCetak, labelPerLembar, potongNama, susunLabel } from './label'

describe('tata letak label', () => {
  it('jumlah label per lembar', () => {
    expect(labelPerLembar(TATA_LETAK['a4-3x8'])).toBe(24)
    expect(labelPerLembar(TATA_LETAK['kecil-5x13'])).toBe(65)
  })
  it('semua label muat di kertas A4 dengan margin tidak negatif', () => {
    for (const t of Object.values(TATA_LETAK)) {
      expect(t.kiri).toBeGreaterThanOrEqual(0)
      expect(t.atas).toBeGreaterThanOrEqual(0)
      expect(t.kiri + t.kolom * t.lebar).toBeLessThanOrEqual(KERTAS.lebar)
      expect(t.atas + t.baris * t.tinggi).toBeLessThanOrEqual(KERTAS.tinggi)
    }
  })
  it('salinan menggandakan tiap barang berurutan dan dibatasi 1 sampai 20', () => {
    expect(susunLabel([{ id: 'a' }, { id: 'b' }], 2).map((x) => x.id)).toEqual(['a', 'a', 'b', 'b'])
    expect(susunLabel([{ id: 'a' }], 0)).toHaveLength(1)
    expect(susunLabel([{ id: 'a' }], 'x')).toHaveLength(1)
    expect(susunLabel([{ id: 'a' }], 999)).toHaveLength(20)
  })
  it('membagi ke lembar; lembar terakhir boleh tidak penuh', () => {
    const t = TATA_LETAK['a4-3x8']
    const l = bagiLembar(Array.from({ length: 50 }, (_, i) => i), t)
    expect(l.map((x) => x.length)).toEqual([24, 24, 2])
    expect(jumlahLembar(50, t)).toBe(3)
    expect(jumlahLembar(24, t)).toBe(1)
    expect(jumlahLembar(25, t)).toBe(2)
    expect(bagiLembar([], t)).toEqual([])
  })
  it('memotong nama panjang dengan …', () => {
    expect(potongNama('Kopi', 10)).toBe('Kopi')
    expect(potongNama('Minyak Goreng Bimoli Kemasan 2 Liter', 14)).toBe('Minyak Goreng…')
    expect(potongNama('  a   b  ', 10)).toBe('a b')
  })
  it('kode cetak: kode buatan didahulukan, lalu kode pertama', () => {
    expect(kodeCetak({ kode: ['8991', 'ITG-ABCDEF'] })).toBe('ITG-ABCDEF')
    expect(kodeCetak({ kode: ['8991', '8992'] })).toBe('8991')
    expect(kodeCetak({ kode: [] })).toBe('')
    expect(kodeCetak({})).toBe('')
  })
})
