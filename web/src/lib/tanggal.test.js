import { describe, expect, it } from 'vitest'
import { geserHari, hariIni, jamDari, labelTanggal, tanggalJamDari, tanggalValid } from './tanggal'

describe('hariIni (Asia/Jakarta)', () => {
  it('pukul 17.00 UTC sudah hari berikutnya di Jakarta', () => {
    expect(hariIni(Date.UTC(2026, 10, 29, 16, 59))).toBe('2026-11-29')
    expect(hariIni(Date.UTC(2026, 10, 29, 17, 0))).toBe('2026-11-30')
  })
})

describe('geserHari / tanggalValid', () => {
  it('menggeser lintas bulan dan tahun', () => {
    expect(geserHari('2026-12-01', -1)).toBe('2026-11-30')
    expect(geserHari('2026-12-31', 1)).toBe('2027-01-01')
  })
  it('menolak tanggal tidak nyata', () => {
    expect(tanggalValid('2026-02-30')).toBe(false)
    expect(tanggalValid('29-11-2026')).toBe(false)
    expect(tanggalValid('2026-11-29')).toBe(true)
  })
})

describe('jamDari / tanggalJamDari / labelTanggal', () => {
  it('memotong tanpa konversi zona', () => {
    expect(jamDari('2026-11-29T17:45:10+07:00')).toBe('17.45')
    expect(tanggalJamDari('2026-11-29T07:05:00+07:00')).toBe('29/11/2026 07.05')
    expect(jamDari('rusak')).toBe('')
  })
  it('label memuat hari dan bulan bahasa Indonesia', () => {
    const l = labelTanggal('2026-11-29')
    expect(l).toContain('Minggu')
    expect(l).toContain('November')
    expect(l).toContain('2026')
  })
})
