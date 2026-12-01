import { describe, expect, it } from 'vitest'
import { cocokKode, mungkinKode, pesanKode } from './kode'
import { saring, saringKelola } from './barang'

const daftar = [
  { id: 'a', nama: 'Kopi Sachet', kategori: '', stok: 5, batas_minimum: 1, aktif: true, kode: ['8991234567890', 'ITG-ABC234'] },
  { id: 'b', nama: 'Teh Botol', kategori: '', stok: 5, batas_minimum: 1, aktif: true, kode: ['0123'] },
  { id: 'c', nama: 'Gula', kategori: '', stok: 5, batas_minimum: 1, aktif: true },
]

describe('cocokKode', () => {
  it('cocok persis, tanpa membedakan huruf besar kecil dan spasi di ujung', () => {
    expect(cocokKode(daftar, '8991234567890')?.id).toBe('a')
    expect(cocokKode(daftar, ' itg-abc234 ')?.id).toBe('a')
  })
  it('tidak cocok sebagian dan tidak error pada barang tanpa kode', () => {
    expect(cocokKode(daftar, '899123')).toBeUndefined()
    expect(cocokKode(daftar, '')).toBeUndefined()
    expect(cocokKode(daftar, 'Gula')).toBeUndefined()
  })
  it('kode berawalan nol tetap utuh sebagai teks', () => {
    expect(cocokKode(daftar, '0123')?.id).toBe('b')
    expect(cocokKode(daftar, '123')).toBeUndefined()
  })
})

describe('pesanKode', () => {
  it('menerima kode sah', () => expect(pesanKode('8991234567890')).toBe(''))
  it('menolak kosong, terlalu pendek, karakter asing, awalan rumus', () => {
    expect(pesanKode('  ')).toMatch(/Isi/)
    expect(pesanKode('ab')).toMatch(/3 sampai 40/)
    expect(pesanKode('ab cd')).toMatch(/3 sampai 40/)
    expect(pesanKode('=SUM(1)')).toMatch(/diawali/)
    expect(pesanKode('-abc')).toMatch(/diawali/)
    expect(pesanKode('a'.repeat(41))).toMatch(/3 sampai 40/)
  })
  it('menolak kode kembar (huruf besar kecil sama) dan batas 5 kode', () => {
    expect(pesanKode('itg-abc234', ['ITG-ABC234'])).toMatch(/sudah ada/)
    expect(pesanKode('kode6', ['k1a', 'k2a', 'k3a', 'k4a', 'k5a'])).toMatch(/Paling banyak 5/)
  })
})

describe('mungkinKode', () => {
  it('sah sebagai kode dan memuat angka', () => {
    expect(mungkinKode('8991234567890')).toBe(true)
    expect(mungkinKode('ITG-ABC234')).toBe(true)
  })
  it('kata biasa atau teks dengan spasi bukan kode', () => {
    expect(mungkinKode('kopi')).toBe(false)
    expect(mungkinKode('kopi susu 2')).toBe(false)
    expect(mungkinKode('12')).toBe(false)
  })
})

describe('pencarian lewat kode persis', () => {
  it('saring (Kasir, Barang masuk) menemukan barang lewat kodenya', () => {
    expect(saring(daftar, '8991234567890', '').map((b) => b.id)).toEqual(['a'])
    expect(saring(daftar, '899123', '').map((b) => b.id)).toEqual([])
    expect(saring(daftar, 'kopi', '').map((b) => b.id)).toEqual(['a'])
  })
  it('saringKelola (halaman Barang) juga', () => {
    expect(saringKelola(daftar, '0123', 'semua').map((b) => b.id)).toEqual(['b'])
    expect(saringKelola(daftar, 'gula', 'semua').map((b) => b.id)).toEqual(['c'])
  })
})
