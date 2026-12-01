import { describe, expect, it } from 'vitest'
import { UMUR_SESI_MS, bacaSesi, bentukSesi } from './sesi'

const data = { token: 'tok', peran: 'kasir', id: 'k1', nama: 'Kasir 1' }

describe('sesi di HP', () => {
  it('berlaku sampai sedikit sebelum token kedaluwarsa di server (6 jam)', () => {
    expect(UMUR_SESI_MS).toBeLessThan(6 * 3600 * 1000)
    const s = bentukSesi(data, 1000)
    expect(s.exp).toBe(1000 + UMUR_SESI_MS)
    expect(bacaSesi(JSON.stringify(s), 1000 + UMUR_SESI_MS - 1)).toMatchObject(data)
    expect(bacaSesi(JSON.stringify(s), 1000 + UMUR_SESI_MS)).toEqual({})
  })
  it('kosong, rusak, atau tanpa kolom wajib dibaca sebagai tidak ada sesi', () => {
    expect(bacaSesi(null)).toEqual({})
    expect(bacaSesi('')).toEqual({})
    expect(bacaSesi('{rusak')).toEqual({})
    expect(bacaSesi(JSON.stringify({ token: 'x' }), 0)).toEqual({})
    expect(bacaSesi(JSON.stringify({ ...data, exp: 'besok' }), 0)).toEqual({})
  })
  it('tidak menyimpan PIN', () => {
    expect(Object.keys(bentukSesi({ ...data, pin: '123456' })).sort()).toEqual(['exp', 'id', 'nama', 'peran', 'token'])
  })
})
