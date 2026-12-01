import { describe, expect, it } from 'vitest'
import { formDariPengaturan, perubahanPengaturan, validasiPengaturan } from './pengaturan'

const sah = () => ({ nama_usaha: 'Warung Bu Sari', email_pemilik: 'sari@example.com', jam_laporan: '21:00' })

describe('validasiPengaturan', () => {
  it('sah', () => expect(validasiPengaturan(sah())).toEqual({}))
  it('email boleh kosong, tetapi bila diisi harus valid', () => {
    expect(validasiPengaturan({ ...sah(), email_pemilik: '' })).toEqual({})
    expect(validasiPengaturan({ ...sah(), email_pemilik: '  ' })).toEqual({})
    for (const e of ['sari', 'sari@', '@example.com', 'sa ri@example.com', 'sari@example']) {
      expect(validasiPengaturan({ ...sah(), email_pemilik: e }).email_pemilik).toBeTruthy()
    }
  })
  it('nama wajib dan dibatasi', () => {
    expect(validasiPengaturan({ ...sah(), nama_usaha: '  ' }).nama_usaha).toBeTruthy()
    expect(validasiPengaturan({ ...sah(), nama_usaha: 'a'.repeat(61) }).nama_usaha).toBeTruthy()
  })
  it('jam format HH:MM 00:00 sampai 23:59', () => {
    for (const j of ['00:00', '09:05', '23:59']) expect(validasiPengaturan({ ...sah(), jam_laporan: j })).toEqual({})
    for (const j of ['', '9:00', '24:00', '21:60', '2100', 'abc']) {
      expect(validasiPengaturan({ ...sah(), jam_laporan: j }).jam_laporan).toBeTruthy()
    }
  })
})

describe('perubahanPengaturan / formDariPengaturan', () => {
  it('hanya kolom yang berubah, sudah dirapikan', () => {
    const awal = sah()
    expect(perubahanPengaturan(awal, awal)).toEqual({})
    expect(perubahanPengaturan(awal, { ...awal, nama_usaha: '  Warung   Baru ' })).toEqual({ nama_usaha: 'Warung Baru' })
    expect(perubahanPengaturan(awal, { ...awal, email_pemilik: '' })).toEqual({ email_pemilik: '' })
  })
  it('bawaan jam 21:00 bila server belum punya', () => {
    expect(formDariPengaturan({}).jam_laporan).toBe('21:00')
  })
})
