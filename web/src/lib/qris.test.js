import { describe, expect, it } from 'vitest'
import { QRIS_MAKS_BYTE, URUTAN_SISI, formatUkuran, panjangDataUrl, ukuranSkala } from './qris'

describe('ukuranSkala', () => {
  it('memperkecil dengan perbandingan tetap dan tidak pernah memperbesar', () => {
    expect(ukuranSkala(1280, 960, 640)).toEqual({ lebar: 640, tinggi: 480 })
    expect(ukuranSkala(400, 300, 640)).toEqual({ lebar: 400, tinggi: 300 })
    expect(ukuranSkala(300, 1200, 600)).toEqual({ lebar: 150, tinggi: 600 })
  })
  it('hasil bilangan bulat dan minimal 1', () => {
    const u = ukuranSkala(1000, 3, 100)
    expect(Number.isInteger(u.lebar) && Number.isInteger(u.tinggi)).toBe(true)
    expect(u.tinggi).toBeGreaterThanOrEqual(1)
  })
})

describe('target ukuran', () => {
  it('maksimal 45 KB dan data URL-nya di bawah 100 KB per entri cache', () => {
    expect(QRIS_MAKS_BYTE).toBe(46080)
    expect(panjangDataUrl(QRIS_MAKS_BYTE)).toBeLessThan(100 * 1024)
    expect(panjangDataUrl(QRIS_MAKS_BYTE) / QRIS_MAKS_BYTE).toBeGreaterThan(1.3)
    expect(panjangDataUrl(QRIS_MAKS_BYTE) / QRIS_MAKS_BYTE).toBeLessThan(1.36)
  })
  it('urutan sisi menurun dan dimulai dari yang tajam', () => {
    expect(URUTAN_SISI[0]).toBe(640)
    expect([...URUTAN_SISI].sort((a, b) => b - a)).toEqual(URUTAN_SISI)
  })
  it('formatUkuran', () => {
    expect(formatUkuran(900)).toBe('900 B')
    expect(formatUkuran(2048)).toBe('2,0 KB')
    expect(formatUkuran(46080)).toBe('45 KB')
  })
})
