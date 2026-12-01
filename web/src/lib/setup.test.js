import { describe, expect, it } from 'vitest'
import { isiSetup, rapikanKode, validasiSetup } from './setup'

const sah = { kode: 'ABCD2345', nama_usaha: 'Warkop Maju', jenis: 'warkop', email: 'a@b.co', pin_pemilik: '482916', ulang_pemilik: '482916', pin_kasir: '735190', ulang_kasir: '735190' }

describe('rapikanKode', () => {
  it('huruf besar, tanpa tanda hubung atau spasi, dan dipotong 8', () => {
    expect(rapikanKode(' abcd-2345 ')).toBe('ABCD2345')
    expect(rapikanKode('abcd2345xyz')).toBe('ABCD2345')
  })
})

describe('validasiSetup', () => {
  it('isian sah tidak punya galat', () => expect(validasiSetup(sah)).toEqual({}))
  it('menandai tiap kolom yang salah', () => {
    const g = validasiSetup({ ...sah, kode: 'AB', nama_usaha: ' ', jenis: '', email: 'x', pin_pemilik: '111111', pin_kasir: '12345' })
    expect(Object.keys(g).sort()).toEqual(['email', 'jenis', 'kode', 'nama_usaha', 'pin_kasir', 'pin_pemilik'])
  })
  it('PIN lemah, tidak sama, dan PIN kasir sama dengan PIN pemilik ditolak', () => {
    expect(validasiSetup({ ...sah, pin_pemilik: '123456', ulang_pemilik: '123456' }).pin_pemilik).toMatch(/mudah ditebak/)
    expect(validasiSetup({ ...sah, ulang_pemilik: '482917' }).ulang_pemilik).toBe('Kedua PIN tidak sama')
    expect(validasiSetup({ ...sah, pin_kasir: '482916', ulang_kasir: '482916' }).pin_kasir).toMatch(/berbeda/)
  })
  it('email wajib (laporan dikirim ke sana)', () => expect(validasiSetup({ ...sah, email: '' }).email).toBeTruthy())
})

describe('isiSetup', () => {
  it('membuang kolom "ulangi PIN" dan merapikan isian', () => {
    const r = isiSetup({ ...sah, kode: 'abcd-2345', nama_usaha: '  Warkop   Maju ' })
    expect(r).toEqual({ kode: 'ABCD2345', nama_usaha: 'Warkop Maju', jenis: 'warkop', email: 'a@b.co', pin_pemilik: '482916', pin_kasir: '735190' })
  })
})
