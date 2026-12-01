import { describe, expect, it } from 'vitest'
import { normalisasiNomorWa, tautanWa, teksStruk, waktuTampil } from './struk'

describe('normalisasiNomorWa', () => {
  it('mengubah berbagai bentuk ke 62…', () => {
    expect(normalisasiNomorWa('0812-3456-7890')).toBe('6281234567890')
    expect(normalisasiNomorWa('+62 812 3456 7890')).toBe('6281234567890')
    expect(normalisasiNomorWa('81234567890')).toBe('6281234567890')
    expect(normalisasiNomorWa('6281234567890')).toBe('6281234567890')
  })
  it('kosong atau tidak masuk akal menghasilkan kosong', () => {
    expect(normalisasiNomorWa('')).toBe('')
    expect(normalisasiNomorWa(null)).toBe('')
    expect(normalisasiNomorWa('abc')).toBe('')
    expect(normalisasiNomorWa('0812')).toBe('')
    expect(normalisasiNomorWa('+1 415 555 0100')).toBe('')
  })
})

describe('waktuTampil', () => {
  it('memotong waktu Jakarta tanpa konversi zona', () => {
    expect(waktuTampil('2026-11-29T17:45:10+07:00')).toBe('29/11/2026 17.45')
    expect(waktuTampil('rusak')).toBe('')
  })
})

const hasil = {
  transaksi: { nomor: 'TRX-20261129-0001', waktu: '2026-11-29T17:45:10+07:00', total: 26500, diterima: 30000, kembalian: 3500 },
  item: [
    { nama_barang: 'Mi Instan Goreng', jumlah: 3, harga_jual: 3500, subtotal: 10500 },
    { nama_barang: 'Roti Tawar', jumlah: 1, harga_jual: 16000, subtotal: 16000 },
  ],
}

describe('teksStruk', () => {
  const t = teksStruk('Warung Bu Sari', hasil)
  it('memuat nama usaha, nomor, rincian, total, dan kembalian', () => {
    expect(t).toContain('*Warung Bu Sari*')
    expect(t).toContain('No: TRX-20261129-0001')
    expect(t).toContain('29/11/2026 17.45')
    expect(t).toContain('3 x Rp3.500 = Rp10.500')
    expect(t).toContain('Total: Rp26.500')
    expect(t).toContain('Diterima: Rp30.000')
    expect(t).toContain('Kembalian: Rp3.500')
  })
  it('penjualan yang belum terkirim: nomor "menyusul", bukan kosong', () => {
    const t = teksStruk('Warung Bu Sari', { ...hasil, transaksi: { ...hasil.transaksi, nomor: '' } })
    expect(t).toContain('No: menyusul')
    expect(t).not.toMatch(/No: TRX|No: \n/)
  })
  it('QRIS: menyebut QRIS dan tidak memuat uang diterima atau kembalian', () => {
    const q = teksStruk('Warung Bu Sari', { ...hasil, transaksi: { ...hasil.transaksi, metode: 'qris', diterima: 26500, kembalian: 0 } })
    expect(q).toContain('Dibayar: QRIS')
    expect(q).toContain('Total: Rp26.500')
    expect(q).not.toMatch(/Diterima|Kembalian/)
  })
  it('tidak memuat nomor pelanggan atau data kasir', () => {
    expect(t).not.toMatch(/kasir|pemilik|62\d{8,}/i)
  })
})

describe('tautanWa', () => {
  it('menyandikan teks, dengan atau tanpa nomor', () => {
    expect(tautanWa('6281234567890', 'a b\nc')).toBe('https://wa.me/6281234567890?text=a%20b%0Ac')
    expect(tautanWa('', 'x')).toBe('https://wa.me/?text=x')
  })
})
