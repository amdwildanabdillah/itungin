import { describe, expect, it } from 'vitest'
import { KUNCI_TUR, LANGKAH_TUR, tandaiTurSelesai, turSudahSelesai } from './tur'

const simpan = (isi = {}) => ({ getItem: (k) => isi[k] ?? null, setItem: (k, v) => (isi[k] = v) })

describe('tur pemilik', () => {
  it('tiga langkah: cara jual, tambah barang, tutup shift, dengan teks pendek', () => {
    expect(LANGKAH_TUR.map((l) => l.judul)).toEqual(['1. Cara jual', '2. Tambah barang', '3. Tutup shift'])
    for (const l of LANGKAH_TUR) expect(l.isi.length).toBeLessThan(260)
  })
  it('penanda per perangkat di localStorage', () => {
    const s = simpan()
    expect(turSudahSelesai(s)).toBe(false)
    tandaiTurSelesai(s)
    expect(s.getItem(KUNCI_TUR)).toBe('1')
    expect(turSudahSelesai(s)).toBe(true)
  })
  it('penyimpanan tidak bisa dibaca: dianggap selesai (tidak mengganggu)', () => {
    expect(turSudahSelesai({ getItem: () => { throw new Error('x') } })).toBe(true)
  })
})
