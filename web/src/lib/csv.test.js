import { describe, expect, it } from 'vitest'
import { bacaCsv, bacaRupiah, buatCsv, dekodeBerkas, deteksiPemisah } from './csv'

describe('bacaCsv', () => {
  it('mengenali pemisah titik koma, koma, dan tab', () => {
    expect(bacaCsv('a;b;c\n1;2;3').baris).toEqual([['a', 'b', 'c'], ['1', '2', '3']])
    expect(bacaCsv('a,b,c\n1,2,3').pemisah).toBe(',')
    expect(bacaCsv('a\tb\n1\t2').pemisah).toBe('\t')
    expect(deteksiPemisah('satu')).toBe(',')
  })
  it('membuang BOM dan menerima CRLF, LF, dan CR', () => {
    expect(bacaCsv('﻿nama;harga\r\nKopi;1000\r\nTeh;2000\r\n').baris).toEqual([['nama', 'harga'], ['Kopi', '1000'], ['Teh', '2000']])
    expect(bacaCsv('a;b\rc;d').baris).toEqual([['a', 'b'], ['c', 'd']])
  })
  it('mendukung kutip, kutip ganda, pemisah, dan baris baru di dalam sel', () => {
    const r = bacaCsv('nama;ket\n"Kopi; susu";"ia berkata ""enak"""\n"baris\nbaru";x')
    expect(r.baris[1]).toEqual(['Kopi; susu', 'ia berkata "enak"'])
    expect(r.baris[2]).toEqual(['baris\nbaru', 'x'])
  })
  it('melewati baris kosong dan baris yang hanya pemisah, tetapi menjaga sel kosong di tengah', () => {
    expect(bacaCsv('a;b;c\n;;\n\n1;;3\n').baris).toEqual([['a', 'b', 'c'], ['1', '', '3']])
  })
  it('berkas tanpa baris akhir tetap terbaca', () => {
    expect(bacaCsv('a;b\n1;2').baris.length).toBe(2)
  })
})

describe('dekodeBerkas', () => {
  it('UTF-8 sah dibaca apa adanya', () => {
    const r = dekodeBerkas(new TextEncoder().encode('Kopi Susu é'))
    expect(r.teks).toBe('Kopi Susu é')
    expect(r.peringatan).toBe('')
  })
  it('bukan UTF-8 dibaca sebagai Windows-1252 dengan peringatan', () => {
    const r = dekodeBerkas(Uint8Array.from([0x43, 0x61, 0x66, 0xe9])) // "Café" Windows-1252
    expect(r.teks).toBe('Café')
    expect(r.peringatan).toMatch(/Windows-1252/)
  })
})

describe('bacaRupiah', () => {
  it.each([
    ['1500', 1500], ['1.500', 1500], ['Rp1.500', 1500], ['Rp 1.500', 1500], ['rp. 12.000', 12000], ['1.500,00', 1500], [' 0 ', 0], ['1.000.000', 1000000],
  ])('%s -> %i', (teks, nilai) => expect(bacaRupiah(teks)).toEqual({ nilai }))
  it('kosong', () => expect(bacaRupiah('  ')).toEqual({ kosong: true }))
  it.each(['1500,50', '1,500', '1.5', '1.50', '12a', '-5', '1.5000', 'Rp'])('menolak %s', (teks) => {
    const r = bacaRupiah(teks)
    expect(r.galat || r.kosong).toBeTruthy()
    expect(r.nilai).toBeUndefined()
  })
})

describe('buatCsv', () => {
  it('memakai ; dan BOM, mengutip sel yang perlu, dan bisa dibaca kembali', () => {
    const baris = [['nama', 'ket'], ['Kopi; susu', 'dia "enak"'], ['baris\nbaru', '']]
    const teks = buatCsv(baris)
    expect(teks.charCodeAt(0)).toBe(0xfeff)
    expect(bacaCsv(teks).baris).toEqual([['nama', 'ket'], ['Kopi; susu', 'dia "enak"'], ['baris\nbaru', '']].map((r) => r))
  })
  it('tanpa BOM bila diminta', () => expect(buatCsv([['a']], { bom: false })).toBe('a\r\n'))
})
