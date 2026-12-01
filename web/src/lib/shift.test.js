import { describe, expect, it } from 'vitest'
import { hitungLaci, labelBuka, perluCatatan, teksKoreksi, teksSelisih } from './shift'

describe('hitungLaci / teksSelisih / perluCatatan', () => {
  it('pas, lebih, kurang', () => {
    expect(hitungLaci(112000, 112000)).toEqual({ seharusnya: 112000, selisih: 0, arah: 'pas' })
    expect(hitungLaci(112000, 110000)).toEqual({ seharusnya: 112000, selisih: -2000, arah: 'kurang' })
    expect(hitungLaci(10000, 10300)).toEqual({ seharusnya: 10000, selisih: 300, arah: 'lebih' })
  })
  it('teks selisih memakai kata, bukan hanya tanda atau warna', () => {
    expect(teksSelisih(0)).toBe('Pas')
    expect(teksSelisih(300)).toBe('Lebih Rp300')
    expect(teksSelisih(-2000)).toBe('Kurang Rp2.000')
  })
  it('catatan wajib hanya bila ada selisih', () => {
    expect(perluCatatan(0)).toBe(false)
    expect(perluCatatan(-1)).toBe(true)
    expect(perluCatatan(1)).toBe(true)
  })
})

describe('labelBuka / teksKoreksi', () => {
  it('shift kemarin ditandai', () => {
    expect(labelBuka({ buka: '2026-11-29T08:05:00+07:00', kemarin: false })).toBe('Dibuka pukul 08.05')
    expect(labelBuka({ buka: '2026-11-28T20:00:00+07:00', kemarin: true })).toBe('Dibuka kemarin pukul 20.00')
  })
  it('koreksi menyebut tunai dan QRIS yang berubah', () => {
    expect(teksKoreksi({ tunai: -5000, qris: 0 })).toBe('Ada perubahan setelah shift ditutup (tunai -Rp5.000). Angka shift di atas tidak diubah.')
    expect(teksKoreksi({ tunai: -5000, qris: -3500 })).toContain('QRIS -Rp3.500')
  })
})
