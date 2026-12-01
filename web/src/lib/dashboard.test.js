import { describe, expect, it } from 'vitest'
import {
  formatRingkas, labelJam, potong, rentangJam, ringkasanJam, ringkasanOmzet, selisihTeks, skalaSumbu, tampilkanLabel, tinggiBatang,
} from './dashboard'
import { labelPendek } from './tanggal'

describe('selisihTeks', () => {
  it('naik, turun, sama', () => {
    expect(selisihTeks(150000, 120000)).toEqual({ arah: 'naik', teks: 'Naik Rp30.000 dari kemarin' })
    expect(selisihTeks(100000, 120000)).toEqual({ arah: 'turun', teks: 'Turun Rp20.000 dari kemarin' })
    expect(selisihTeks(5, 5)).toEqual({ arah: 'sama', teks: 'Sama seperti kemarin' })
  })
  it('jumlah transaksi memakai satuan transaksi', () => {
    expect(selisihTeks(12, 9, 'jumlah').teks).toBe('Naik 3 transaksi dari kemarin')
  })
  it('kemarin nol: tanpa pembagian nol dan tanpa persen', () => {
    expect(selisihTeks(50000, 0)).toEqual({ arah: 'baru', teks: 'Kemarin belum ada penjualan' })
    expect(selisihTeks(0, 0)).toEqual({ arah: 'kosong', teks: 'Belum ada penjualan' })
    expect(selisihTeks(0, 70000).arah).toBe('turun')
  })
})

describe('formatRingkas', () => {
  it('penuh di bawah 10.000, ringkas sesudahnya', () => {
    expect(formatRingkas(0)).toBe('0')
    expect(formatRingkas(5000)).toBe('5.000')
    expect(formatRingkas(9999)).toBe('9.999')
    expect(formatRingkas(10000)).toBe('10 rb')
    expect(formatRingkas(25000)).toBe('25 rb')
    expect(formatRingkas(1_500_000)).toBe('1,5 jt')
    expect(formatRingkas(2_000_000)).toBe('2 jt')
  })
})

describe('skalaSumbu / tinggiBatang', () => {
  it('membulatkan batas atas ke 1, 2, 5, atau 10 x pangkat', () => {
    expect(skalaSumbu(1).atas).toBe(1)
    expect(skalaSumbu(3).atas).toBe(5)
    expect(skalaSumbu(120000).atas).toBe(200000)
    expect(skalaSumbu(430000).atas).toBe(500000)
    expect(skalaSumbu(520000).atas).toBe(1000000)
    expect(skalaSumbu(120000).ticks).toEqual([0, 100000, 200000])
  })
  it('hitungan: tanpa tanda desimal', () => {
    expect(skalaSumbu(1, true)).toEqual({ atas: 2, ticks: [0, 1, 2] })
    expect(skalaSumbu(5, true).ticks).toEqual([0, 5])
    expect(skalaSumbu(0, true).ticks).toEqual([0, 1, 2])
  })
  it('batang positif selalu terlihat, nol tidak digambar, tidak melebihi tinggi', () => {
    expect(tinggiBatang(0, 100, 160)).toBe(0)
    expect(tinggiBatang(1, 100000, 160)).toBe(2)
    expect(tinggiBatang(100, 100, 160)).toBe(160)
    expect(tinggiBatang(500, 100, 160)).toBe(160)
    expect(tinggiBatang(50, 100, 160)).toBe(80)
  })
})

describe('tampilkanLabel / potong', () => {
  it('7 hari semua, 30 hari tiap 5 dengan yang terakhir selalu tampil', () => {
    expect([...Array(7).keys()].every((i) => tampilkanLabel(i, 7))).toBe(true)
    const tampil = [...Array(30).keys()].filter((i) => tampilkanLabel(i, 30))
    expect(tampil).toEqual([4, 9, 14, 19, 24, 29])
  })
  it('potong mengambil n terakhir', () => {
    expect(potong([1, 2, 3, 4], 2)).toEqual([3, 4])
    expect(potong([1, 2], 7)).toEqual([1, 2])
  })
})

describe('ringkasan teks', () => {
  it('omzet: total, rata-rata, tertinggi, terendah', () => {
    const t = ['2026-11-23', '2026-11-24', '2026-11-25']
    const s = ringkasanOmzet(t, [0, 30000, 10000])
    expect(s).toContain('total Rp40.000')
    expect(s).toContain('rata-rata Rp13.333 per hari')
    expect(s).toContain('Tertinggi Rp30.000 pada ' + labelPendek('2026-11-24'))
    expect(s).toContain('Terendah Rp0 pada ' + labelPendek('2026-11-23'))
  })
  it('omzet nol semua: kalimat kosong, bukan angka nol', () => {
    expect(ringkasanOmzet(['2026-11-23', '2026-11-24'], [0, 0])).toBe('Belum ada penjualan dalam 2 hari terakhir.')
  })
  it('jam ramai: puncak pertama bila seri, dan kosong', () => {
    const h = Array(24).fill(0)
    h[9] = 4
    h[19] = 4
    expect(ringkasanJam(h)).toContain('pukul 09.00 sampai 09.59, 4 transaksi. Total 8 transaksi.')
    expect(ringkasanJam(Array(24).fill(0))).toBe('Belum ada transaksi pada periode ini.')
    expect(labelJam(7)).toBe('07.00')
  })
})

describe('rentangJam', () => {
  const dengan = (...jam) => {
    const h = Array(24).fill(0)
    jam.forEach((x) => (h[x] = 1))
    return h
  }
  it('kosong -> null', () => expect(rentangJam(Array(24).fill(0))).toBeNull())
  it('selalu minimal 8 jam dan ada di dalam 0..23', () => {
    for (const jam of [[12], [0], [23], [8, 20], [0, 23]]) {
      const r = rentangJam(dengan(...jam))
      expect(r.sampai - r.dari + 1).toBeGreaterThanOrEqual(8)
      expect(r.dari).toBeGreaterThanOrEqual(0)
      expect(r.sampai).toBeLessThanOrEqual(23)
      for (const j of jam) expect(j >= r.dari && j <= r.sampai).toBe(true)
    }
  })
  it('rentang lebar dipangkas satu jam di kedua sisi', () => {
    expect(rentangJam(dengan(8, 20))).toEqual({ dari: 7, sampai: 21 })
  })
})

describe('labelPendek', () => {
  it('hari singkat, tanggal, bulan singkat', () => {
    const l = labelPendek('2026-11-24')
    expect(l).toContain('24')
    expect(l).toContain('Nov')
    expect(l.split(' ').length).toBe(3)
  })
})
