import { describe, expect, it } from 'vitest'
import { PANJANG_PIN, hapusDigit, sisaDetik, tambahDigit } from './pin'

describe('tambahDigit / hapusDigit', () => {
  it('menambah digit sampai batas panjang PIN', () => {
    let p = ''
    for (const d of '1234567') p = tambahDigit(p, d)
    expect(p).toBe('123456')
    expect(p.length).toBe(PANJANG_PIN)
  })
  it('mengabaikan yang bukan satu digit angka', () => {
    expect(tambahDigit('12', 'a')).toBe('12')
    expect(tambahDigit('12', '34')).toBe('12')
  })
  it('menghapus digit terakhir dan aman pada kosong', () => {
    expect(hapusDigit('123')).toBe('12')
    expect(hapusDigit('')).toBe('')
  })
})

describe('sisaDetik', () => {
  it('membulatkan ke atas dan tidak negatif', () => {
    expect(sisaDetik(30_000, 0)).toBe(30)
    expect(sisaDetik(30_000, 29_100)).toBe(1)
    expect(sisaDetik(30_000, 31_000)).toBe(0)
  })
})
