import { describe, expect, it } from 'vitest'
import { KUNCI_PASANG_NANTI, TUNDA_HARI, pasangDitunda, perluKartuPasang, tundaPasang } from './pasang'

const simpan = (isi = {}) => ({ getItem: (k) => isi[k] ?? null, setItem: (k, v) => (isi[k] = v) })
const HARI = 24 * 3600 * 1000

describe('saran pasang: Nanti diingat 7 hari', () => {
  it('batasnya tujuh hari', () => expect(TUNDA_HARI).toBe(7))
  it('belum pernah menunda: tidak ditunda', () => expect(pasangDitunda(1e12, simpan())).toBe(false))
  it('setelah Nanti: ditunda 6 hari 23 jam, lalu tampil lagi tepat setelah 7 hari', () => {
    const s = simpan()
    const t0 = 1_700_000_000_000
    tundaPasang(t0, s)
    expect(s.getItem(KUNCI_PASANG_NANTI)).toBe(String(t0))
    expect(pasangDitunda(t0 + 6 * HARI + 23 * 3600 * 1000, s)).toBe(true)
    expect(pasangDitunda(t0 + 7 * HARI, s)).toBe(false)
  })
  it('penyimpanan rusak: dianggap tidak ditunda', () => {
    expect(pasangDitunda(1, { getItem: () => { throw new Error('x') } })).toBe(false)
  })
})

describe('perluKartuPasang', () => {
  const s = simpan()
  it('tampil bila bisa dipasang (prompt) atau iOS, dan belum terpasang', () => {
    expect(perluKartuPasang({ bisaPasang: true, petunjukIos: false, terpasang: false }, 1, s)).toBe(true)
    expect(perluKartuPasang({ bisaPasang: false, petunjukIos: true, terpasang: false }, 1, s)).toBe(true)
  })
  it('tidak tampil bila sudah terpasang (standalone) atau tidak ada yang bisa dipasang', () => {
    expect(perluKartuPasang({ bisaPasang: true, petunjukIos: false, terpasang: true }, 1, s)).toBe(false)
    expect(perluKartuPasang({ bisaPasang: false, petunjukIos: false, terpasang: false }, 1, s)).toBe(false)
  })
  it('tidak tampil saat ditunda', () => {
    const t = simpan()
    tundaPasang(1000, t)
    expect(perluKartuPasang({ bisaPasang: true, petunjukIos: false, terpasang: false }, 2000, t)).toBe(false)
  })
})
