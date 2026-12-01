import { describe, expect, it } from 'vitest'
import {
  aturanStok,
  batasiJumlah,
  hapusDigitUang,
  hitungKembalian,
  jumlahBarang,
  nilaiUang,
  pesanStokKurang,
  tambahDigitBoleh0,
  tambahDigitUang,
  tandaKeranjang,
  tombolCepat,
  totalKeranjang,
} from './hitung'

const item = (id, harga_jual, jumlah) => ({ id, harga_jual, jumlah })

describe('totalKeranjang / jumlahBarang', () => {
  it('menjumlah harga x jumlah', () => {
    const k = [item('a', 3500, 4), item('b', 16000, 1)]
    expect(totalKeranjang(k)).toBe(30000)
    expect(jumlahBarang(k)).toBe(5)
  })
  it('keranjang kosong bernilai nol', () => {
    expect(totalKeranjang([])).toBe(0)
    expect(jumlahBarang([])).toBe(0)
  })
  it('hasil tetap bilangan bulat', () => {
    expect(Number.isInteger(totalKeranjang([item('a', 1500, 3), item('b', 2500, 7)]))).toBe(true)
  })
})

describe('hitungKembalian', () => {
  it('menghitung kembalian dan kekurangan', () => {
    expect(hitungKembalian(14000, 20000)).toBe(6000)
    expect(hitungKembalian(14000, 14000)).toBe(0)
    expect(hitungKembalian(14000, 10000)).toBe(-4000)
  })
})

describe('batasiJumlah', () => {
  it('membatasi 0 sampai 999 dan membulatkan ke bawah', () => {
    expect(batasiJumlah(-3)).toBe(0)
    expect(batasiJumlah(5.9)).toBe(5)
    expect(batasiJumlah(5000)).toBe(999)
    expect(batasiJumlah(NaN)).toBe(0)
  })
})

describe('uang diterima dari papan angka', () => {
  it('menyusun digit, tanpa nol di depan', () => {
    let t = ''
    t = tambahDigitUang(t, '0')
    expect(t).toBe('')
    for (const d of '50000') t = tambahDigitUang(t, d)
    expect(t).toBe('50000')
    expect(nilaiUang(t)).toBe(50000)
  })
  it('membatasi panjang dan menghapus digit', () => {
    let t = ''
    for (const d of '12345678901') t = tambahDigitUang(t, d)
    expect(t).toBe('123456789')
    expect(hapusDigitUang('123')).toBe('12')
    expect(nilaiUang('')).toBe(0)
  })
  it('mengabaikan bukan digit', () => {
    expect(tambahDigitUang('1', 'a')).toBe('1')
  })
})

describe('tombolCepat', () => {
  it('uang pas dan pecahan; pecahan di bawah total nonaktif', () => {
    const t = tombolCepat(14000)
    expect(t[0]).toMatchObject({ pas: true, nilai: 14000, aktif: true })
    const aktif = Object.fromEntries(t.map((x) => [x.id, x.aktif]))
    expect(aktif['5000']).toBe(false)
    expect(aktif['10000']).toBe(false)
    expect(aktif['20000']).toBe(true)
    expect(aktif['100000']).toBe(true)
  })
  it('uang pas nonaktif saat total nol', () => {
    expect(tombolCepat(0)[0].aktif).toBe(false)
  })
})

describe('tandaKeranjang', () => {
  it('sama untuk isi sama walau urutan beda, berubah bila jumlah berubah', () => {
    const a = [item('x', 1, 2), item('y', 1, 1)]
    const b = [item('y', 1, 1), item('x', 1, 2)]
    expect(tandaKeranjang(a)).toBe(tandaKeranjang(b))
    expect(tandaKeranjang(a)).not.toBe(tandaKeranjang([item('x', 1, 3), item('y', 1, 1)]))
  })
})

describe('pesanStokKurang', () => {
  it('menyebut nama, jumlah diminta, dan stok', () => {
    expect(pesanStokKurang([{ nama: 'Roti', stok: 1, jumlah: 2 }])).toBe('Roti: diminta 2, stok 1')
  })
})

describe('aturanStok', () => {
  it('di dalam stok selalu boleh', () => {
    expect(aturanStok({ stok: 5, jumlahBaru: 5, peran: 'kasir', izinMinus: false })).toBe('ok')
  })
  it('kasir melebihi stok ditolak, termasuk stok habis', () => {
    expect(aturanStok({ stok: 2, jumlahBaru: 3, peran: 'kasir', izinMinus: false })).toBe('tolak')
    expect(aturanStok({ stok: 0, jumlahBaru: 1, peran: 'kasir', izinMinus: true })).toBe('tolak')
  })
  it('pemilik ditanya dulu, lalu boleh setelah izin', () => {
    expect(aturanStok({ stok: 2, jumlahBaru: 3, peran: 'pemilik', izinMinus: false })).toBe('tanya')
    expect(aturanStok({ stok: 2, jumlahBaru: 3, peran: 'pemilik', izinMinus: true })).toBe('ok')
  })
})

describe('tambahDigitBoleh0 (modal awal, uang di laci)', () => {
  it('"0" yang diketik dianggap terisi, tidak menumpuk nol', () => {
    expect(tambahDigitBoleh0('', '0')).toBe('0')
    expect(tambahDigitBoleh0('0', '0')).toBe('0')
    expect(tambahDigitBoleh0('0', '5')).toBe('5')
  })
  it('menyusun angka biasa dan membatasi panjang', () => {
    let t = ''
    for (const d of '120000') t = tambahDigitBoleh0(t, d)
    expect(t).toBe('120000')
    for (const d of '12345678901') t = tambahDigitBoleh0(t, d)
    expect(t.length).toBe(9)
    expect(tambahDigitBoleh0('1', 'a')).toBe('1')
  })
  it('berbeda dari tambahDigitUang yang mengabaikan nol di awal', () => {
    expect(tambahDigitUang('', '0')).toBe('')
  })
})
