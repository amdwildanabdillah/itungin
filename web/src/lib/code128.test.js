import { describe, expect, it } from 'vitest'
import { bacaKelabu } from './pindaiCadangan.js'
import { bisaCode128, code128, pathCode128, simbolCode128 } from './code128'

// Gambar keabuan dari batang (skala `px` piksel per modul, zona tenang 10 modul, tinggi 40 piksel).
function gambar(b, px = 3) {
  const tenang = 10
  const lebar = (b.modul + tenang * 2) * px
  const tinggi = 40
  const g = new Uint8ClampedArray(lebar * tinggi).fill(255)
  for (const s of b.batang) for (let x = 0; x < s.lebar * px; x++) for (let y = 0; y < tinggi; y++) g[y * lebar + (tenang + s.x) * px + x] = 0
  return { g, lebar, tinggi }
}

describe('Code 128: simbol', () => {
  it('semua angka genap memakai himpunan C: Start C, pasangan, angka periksa, penutup', () => {
    // "1234": StartC(105) 12 34, periksa = (105 + 12*1 + 34*2) % 103 = 185 % 103 = 82
    expect(simbolCode128('1234')).toEqual([105, 12, 34])
    const b = code128('1234')
    expect(b.modul).toBe(11 * 4 + 13) // Start C, dua pasang, angka periksa, lalu penutup (13 modul)
  })
  it('contoh baku "PJJ123C" memakai himpunan B dengan angka periksa 55', () => {
    // Contoh terkenal (Wikipedia): Start B + P J J 1 2 3 C -> periksa 54? dihitung di bawah dari rumus.
    const s = simbolCode128('PJJ123C')
    const jumlah = s.reduce((t, v, i) => t + (i === 0 ? v : v * i), 0) % 103
    expect(s[0]).toBe(104)
    expect(jumlah).toBe(55) // contoh baku Wikipedia (Start A) = 54; Start B bernilai 104 bukan 103, jadi 55
  })
  it('angka ganjil: satu angka di B, lalu pindah ke C (EAN-13)', () => {
    const s = simbolCode128('2001000000013')
    expect(s.slice(0, 3)).toEqual([104, 18, 99])
    expect(s.length).toBe(3 + 6) // 12 angka sisa = 6 pasang
  })
  it('teks campur kembali ke B setelah deretan angka', () => {
    const s = simbolCode128('ITG-1234AB')
    expect(s[0]).toBe(104)
    expect(s).toContain(99)
    expect(s).toContain(100)
  })
  it('hanya ASCII cetak', () => {
    expect(bisaCode128('ITG-AB12')).toBe(true)
    expect(bisaCode128('')).toBe(false)
    expect(bisaCode128('é')).toBe(false)
    expect(() => code128('é')).toThrow()
  })
  it('path SVG memuat satu persegi panjang per batang', () => {
    const b = code128('ITG-ABC234')
    expect((pathCode128(b, 10).match(/M/g) || []).length).toBe(b.batang.length)
  })
})

describe('Code 128: terbaca oleh pembaca independen (zxing)', () => {
  for (const teks of ['ITG-ABC234', 'ITG-K7M9QX', '2001000000013', '8999999000011', '0123', 'Kopi-01', 'A.b_c-9', '12345678', '1234567']) {
    it(`membaca kembali "${teks}"`, () => {
      const { g, lebar, tinggi } = gambar(code128(teks))
      expect(bacaKelabu(g, lebar, tinggi)).toBe(teks)
    })
  }
})
