import { describe, expect, it } from 'vitest'
import { DURASI_GERAK_KURANG_MS, DURASI_MS, modeMandiri, perluPembuka, sudahDitampilkan, tandaiDitampilkan } from './pembuka'

const jendela = ({ mandiri = false, ios = false, sesi = {} } = {}) => ({
  matchMedia: (q) => ({ matches: q.includes('standalone') ? mandiri : false }),
  navigator: { standalone: ios },
  sessionStorage: { getItem: (k) => sesi[k] ?? null, setItem: (k, v) => (sesi[k] = v) },
})

describe('layar pembuka', () => {
  it('durasi tidak lebih dari 1 detik, dan lebih singkat bila gerak dikurangi', () => {
    expect(DURASI_MS).toBeLessThanOrEqual(1000)
    expect(DURASI_GERAK_KURANG_MS).toBeLessThan(DURASI_MS)
  })
  it('hanya saat dibuka dari ikon (Android mandiri atau iOS standalone), tidak di tab peramban', () => {
    expect(perluPembuka(jendela({ mandiri: false }))).toBe(false)
    expect(modeMandiri(jendela({ mandiri: true }))).toBe(true)
    expect(perluPembuka(jendela({ mandiri: true }))).toBe(true)
    expect(perluPembuka(jendela({ ios: true }))).toBe(true)
  })
  it('sekali per sesi buka', () => {
    const w = jendela({ mandiri: true })
    expect(perluPembuka(w)).toBe(true)
    tandaiDitampilkan(w)
    expect(sudahDitampilkan(w)).toBe(true)
    expect(perluPembuka(w)).toBe(false)
  })
  it('penyimpanan sesi tidak tersedia: tidak melempar galat', () => {
    const w = { ...jendela({ mandiri: true }), sessionStorage: { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } } }
    expect(() => perluPembuka(w)).not.toThrow()
    expect(() => tandaiDitampilkan(w)).not.toThrow()
  })
})
