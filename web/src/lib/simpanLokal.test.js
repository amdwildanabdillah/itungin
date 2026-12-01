import { describe, expect, it } from 'vitest'
import { AWALAN, penyimpananMemori } from './simpanLokal'

describe('penyimpanan (antarmuka sama dengan IndexedDB)', () => {
  it('simpan, ambil, hapus', async () => {
    const p = penyimpananMemori()
    await p.simpan('a', { x: 1 })
    expect(await p.ambil('a')).toEqual({ x: 1 })
    await p.hapus('a')
    expect(await p.ambil('a')).toBeUndefined()
  })
  it('perbarui bersifat baca-ubah-tulis per kunci', async () => {
    const p = penyimpananMemori()
    await p.simpan('n', 1)
    await p.perbarui('n', (v) => v + 1)
    await p.perbarui('baru', (v) => (v ?? 0) + 5)
    expect(await p.ambil('n')).toBe(2)
    expect(await p.ambil('baru')).toBe(5)
  })
  it('daftar per awalan, dan hapusAwalan tidak menyentuh antrean', async () => {
    const p = penyimpananMemori()
    await p.simpan(AWALAN.antrean + '1', { id: '1' })
    await p.simpan(AWALAN.antrean + '2', { id: '2' })
    await p.simpan(AWALAN.barang, [1])
    await p.simpan(AWALAN.shift + 'k1', { id: 's' })
    expect((await p.semua(AWALAN.antrean)).map((e) => e.id).sort()).toEqual(['1', '2'])
    await p.hapusAwalan('cache:')
    expect(await p.ambil(AWALAN.barang)).toBeUndefined()
    expect(await p.ambil(AWALAN.shift + 'k1')).toBeUndefined()
    expect(await p.semua(AWALAN.antrean)).toHaveLength(2)
  })
})

describe('simpan objek reaktif', () => {
  it('disimpan sebagai salinan polos (Proxy tidak bisa dikloning IndexedDB)', async () => {
    const { reactive } = await import('vue')
    const g = penyimpananMemori()
    await g.simpan('k', reactive({ a: [1, { b: 2 }] }))
    expect(await g.ambil('k')).toEqual({ a: [1, { b: 2 }] })
  })
})
