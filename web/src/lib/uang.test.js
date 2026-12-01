import { describe, expect, it } from 'vitest'
import { formatRupiah } from './uang'

describe('formatRupiah', () => {
  it('memakai pemisah ribuan titik tanpa spasi', () => {
    expect(formatRupiah(12500)).toBe('Rp12.500')
    expect(formatRupiah(1250000)).toBe('Rp1.250.000')
  })
  it('menangani nol, ratusan, dan negatif', () => {
    expect(formatRupiah(0)).toBe('Rp0')
    expect(formatRupiah(999)).toBe('Rp999')
    expect(formatRupiah(-5000)).toBe('-Rp5.000')
  })
  it('menolak desimal', () => {
    expect(() => formatRupiah(1.5)).toThrow()
  })
})
