import { describe, expect, it, vi } from 'vitest'
import { cegahKarakterBukanAngka, saringAngka, tempelAngkaKe } from './masukan'

describe('saringAngka', () => {
  it('membuang huruf dan simbol, menyisakan digit', () => {
    expect(saringAngka('12abc34')).toBe('1234')
    expect(saringAngka('Rp 1.250.000,-')).toBe('1250000')
    expect(saringAngka('+62 812-3456-7890')).toBe('6281234567890')
    expect(saringAngka('-5')).toBe('5')
    expect(saringAngka('1e5')).toBe('15')
    expect(saringAngka('<script>')).toBe('')
  })
  it('membatasi panjang', () => {
    expect(saringAngka('123456789012', 9)).toBe('123456789')
    expect(saringAngka('99', 0)).toBe('')
  })
  it('digit bergaya lain (Arab-Indic, lebar penuh) tidak lolos', () => {
    expect(saringAngka('١٢٣')).toBe('')
    expect(saringAngka('１２３')).toBe('')
    expect(saringAngka('1٣2')).toBe('12')
  })
  it('null dan undefined menjadi kosong', () => {
    expect(saringAngka(null)).toBe('')
    expect(saringAngka(undefined)).toBe('')
    expect(saringAngka(123)).toBe('123')
  })
})

describe('cegahKarakterBukanAngka (saat mengetik)', () => {
  const peristiwa = (data, inputType = 'insertText') => ({ data, inputType, preventDefault: vi.fn() })
  it('menolak huruf dan simbol', () => {
    for (const d of ['a', 'Z', '-', '.', ',', ' ', 'e', '+']) {
      const e = peristiwa(d)
      expect(cegahKarakterBukanAngka(e)).toBe(true)
      expect(e.preventDefault).toHaveBeenCalled()
    }
  })
  it('membiarkan digit', () => {
    const e = peristiwa('7')
    expect(cegahKarakterBukanAngka(e)).toBe(false)
    expect(e.preventDefault).not.toHaveBeenCalled()
  })
  it('membiarkan hapus dan tempelan (ditangani terpisah)', () => {
    expect(cegahKarakterBukanAngka(peristiwa(null, 'deleteContentBackward'))).toBe(false)
    expect(cegahKarakterBukanAngka(peristiwa('abc', 'insertFromPaste'))).toBe(false)
  })
})

describe('tempelAngkaKe (saat menempel)', () => {
  const kolom = (value, a = value.length, b = a) => ({ value, selectionStart: a, selectionEnd: b, setSelectionRange: vi.fn() })
  const tempel = (el, teks) => ({ target: el, clipboardData: { getData: () => teks }, preventDefault: vi.fn() })

  it('tempelan campuran disaring jadi digit', () => {
    const el = kolom('')
    const e = tempel(el, 'Rp 12.500,- ya')
    expect(tempelAngkaKe(e, 10)).toBe('12500')
    expect(el.value).toBe('12500')
    expect(e.preventDefault).toHaveBeenCalled()
  })
  it('disisipkan di posisi kursor dan mengganti teks yang terpilih', () => {
    expect(tempelAngkaKe(tempel(kolom('1200', 2), 'x99y'), 10)).toBe('129900')
    expect(tempelAngkaKe(tempel(kolom('123456', 1, 4), '77'), 10)).toBe('17756')
  })
  it('tetap dibatasi panjang maksimum', () => {
    expect(tempelAngkaKe(tempel(kolom('12345'), '678901234'), 9)).toBe('123456789')
  })
  it('tempelan tanpa digit tidak mengubah isi', () => {
    expect(tempelAngkaKe(tempel(kolom('42'), 'abc'), 9)).toBe('42')
  })
})
