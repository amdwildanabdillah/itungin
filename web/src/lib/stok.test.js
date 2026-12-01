import { describe, expect, it } from 'vitest'
import { barisMasukBaru, isiBarisMasuk, isiKoreksi, isiTambahStok, labelRiwayat, periksaBarisMasuk, selisihKoreksi, tandaiSelisih, teksStokBerubah, validasiKoreksi, validasiTambahStok } from './stok'

const A = { id: 'a1', nama: 'Kopi', satuan: 'sachet', stok: 10, harga_modal: 1200 }

describe('+ Stok', () => {
  it('jumlah wajib, minimal 1, hanya angka, maksimal sejuta', () => {
    expect(validasiTambahStok('')).toHaveProperty('jumlah')
    expect(validasiTambahStok('0')).toHaveProperty('jumlah')
    expect(validasiTambahStok('1000001')).toHaveProperty('jumlah')
    expect(validasiTambahStok('5')).toEqual({})
  })
  it('isi permintaan memakai harga modal yang ada (tidak berubah) dan id dari pemanggil', () => {
    expect(isiTambahStok({ id: 'u1', barang: A, jumlahTeks: '5' })).toEqual({ id: 'u1', id_barang: 'a1', jumlah: 5, harga_modal: 1200 })
  })
})

describe('koreksi stok', () => {
  it('stok yang benar wajib dan harus beda dari stok sekarang', () => {
    expect(validasiKoreksi({ stokBaruTeks: '', alasan: 'hitung fisik' }, 10).stok_baru).toBeTruthy()
    expect(validasiKoreksi({ stokBaruTeks: '10', alasan: 'hitung fisik' }, 10).stok_baru).toMatch(/Sama/)
    expect(validasiKoreksi({ stokBaruTeks: '8', alasan: 'hitung fisik' }, 10)).toEqual({})
    expect(validasiKoreksi({ stokBaruTeks: '0', alasan: 'habis terjual di luar' }, 10)).toEqual({}) // nol sah
  })
  it('alasan wajib 3 sampai 100 huruf (spasi ganda dirapikan)', () => {
    expect(validasiKoreksi({ stokBaruTeks: '8', alasan: '' }, 10).alasan).toBeTruthy()
    expect(validasiKoreksi({ stokBaruTeks: '8', alasan: ' ab ' }, 10).alasan).toBeTruthy()
    expect(validasiKoreksi({ stokBaruTeks: '8', alasan: 'x'.repeat(101) }, 10).alasan).toBeTruthy()
    expect(validasiKoreksi({ stokBaruTeks: '8', alasan: 'abc' }, 10)).toEqual({})
  })
  it('isi permintaan membawa stok lama untuk pemeriksaan di server', () => {
    expect(isiKoreksi({ id: 'u2', barang: A, stokBaruTeks: '8', alasan: '  hitung   fisik ' })).toEqual({ id: 'u2', id_barang: 'a1', stok_lama: 10, stok_baru: 8, alasan: 'hitung fisik' })
  })
  it('selisih bertanda', () => {
    expect(selisihKoreksi(10, '7')).toBe(-3)
    expect(tandaiSelisih(-3)).toBe('-3')
    expect(tandaiSelisih(5)).toBe('+5')
    expect(selisihKoreksi(10, '')).toBeNull()
  })
})

describe('barang masuk banyak sekaligus', () => {
  it('tiap baris punya id sendiri dan modal terisi harga terakhir', () => {
    let n = 0
    const b1 = barisMasukBaru(A, () => `id${++n}`)
    const b2 = barisMasukBaru({ ...A, id: 'a2' }, () => `id${++n}`)
    expect([b1.id, b2.id]).toEqual(['id1', 'id2'])
    expect(b1.modal).toBe('1200')
  })
  it('memeriksa semua baris dan menandai galat per baris', () => {
    const b1 = barisMasukBaru(A)
    const b2 = barisMasukBaru({ ...A, id: 'a2' })
    b1.jumlah = '5'
    expect(periksaBarisMasuk([b1, b2])).toBe(false)
    expect(b1.galat).toEqual({})
    expect(b2.galat.jumlah).toBeTruthy()
    b2.jumlah = '3'
    expect(periksaBarisMasuk([b1, b2])).toBe(true)
    expect(isiBarisMasuk(b2)).toEqual({ id: b2.id, id_barang: 'a2', jumlah: 3, harga_modal: 1200 })
  })
  it('daftar kosong tidak sah', () => expect(periksaBarisMasuk([])).toBe(false))
})

describe('tampilan riwayat', () => {
  it('masuk, koreksi dengan alasan, dan stok awal', () => {
    expect(labelRiwayat({ jenis: 'masuk', jumlah: 5 })).toEqual({ judul: 'Barang masuk', jumlah: '+5', detail: '' })
    expect(labelRiwayat({ jenis: '', jumlah: 5 }).judul).toBe('Barang masuk') // baris lama
    expect(labelRiwayat({ jenis: 'koreksi', jumlah: -3, alasan: 'rusak' })).toEqual({ judul: 'Koreksi stok', jumlah: '-3', detail: 'Alasan: rusak' })
    expect(labelRiwayat({ jenis: 'awal', jumlah: 10 }).judul).toBe('Stok awal')
  })
  it('stok sebelum dan sesudah, kosong untuk baris lama', () => {
    expect(teksStokBerubah({ stok_sebelum: 10, stok_sesudah: 15 })).toBe('stok 10 → 15')
    expect(teksStokBerubah({ stok_sebelum: null, stok_sesudah: null })).toBe('')
  })
})
