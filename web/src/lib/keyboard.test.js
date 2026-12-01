import { describe, expect, it, vi } from 'vitest'
import { fokusDiKolomTeks, tafsirTombolAngka, tanganiKeyboardAngka } from './keyboard'

const tombol = (key, ekstra = {}) => ({ key, target: { tagName: 'BODY' }, preventDefault: vi.fn(), ...ekstra })
const handler = () => ({ digit: vi.fn(), hapus: vi.fn(), enter: vi.fn() })

describe('tafsirTombolAngka', () => {
  it('0 sampai 9 mengisi angka', () => {
    for (const d of '0123456789') expect(tafsirTombolAngka(tombol(d))).toEqual({ jenis: 'digit', nilai: d })
  })
  it('Backspace menghapus, Enter menekan tombol utama', () => {
    expect(tafsirTombolAngka(tombol('Backspace'))).toEqual({ jenis: 'hapus' })
    expect(tafsirTombolAngka(tombol('Enter'))).toEqual({ jenis: 'enter' })
  })
  it('tombol lain diabaikan', () => {
    for (const k of ['a', 'Z', '-', '.', ' ', 'Escape', 'Tab', 'ArrowLeft', 'Delete', '10']) expect(tafsirTombolAngka(tombol(k))).toBeNull()
  })
  it('kombinasi dengan Ctrl, Meta, atau Alt diabaikan (Ctrl+5 pindah tab, Ctrl+R muat ulang)', () => {
    for (const m of ['ctrlKey', 'metaKey', 'altKey']) expect(tafsirTombolAngka(tombol('5', { [m]: true }))).toBeNull()
  })
  it('komposisi IME diabaikan', () => {
    expect(tafsirTombolAngka(tombol('5', { isComposing: true }))).toBeNull()
  })
  it('tombol yang ditahan: Backspace berulang boleh, angka dan Enter tidak', () => {
    expect(tafsirTombolAngka(tombol('Backspace', { repeat: true }))).toEqual({ jenis: 'hapus' })
    expect(tafsirTombolAngka(tombol('5', { repeat: true }))).toBeNull()
    expect(tafsirTombolAngka(tombol('Enter', { repeat: true }))).toBeNull()
  })
})

describe('tidak menangkap tombol saat fokus di kolom isian teks', () => {
  const kolomTeks = [
    { tagName: 'INPUT', type: 'text' },
    { tagName: 'INPUT', type: 'search' },
    { tagName: 'INPUT', type: 'tel' },
    { tagName: 'INPUT', type: 'email' },
    { tagName: 'INPUT', type: 'time' },
    { tagName: 'INPUT', type: 'date' },
    { tagName: 'INPUT' }, // type tidak dibaca = text
    { tagName: 'TEXTAREA' },
    { tagName: 'SELECT' },
    { tagName: 'DIV', isContentEditable: true },
  ]
  it('angka, Backspace, dan Enter dibiarkan ke kolom itu', () => {
    for (const target of kolomTeks) {
      expect(fokusDiKolomTeks(target)).toBe(true)
      for (const k of ['5', 'Backspace', 'Enter']) expect(tafsirTombolAngka(tombol(k, { target }))).toBeNull()
    }
  })
  it('tombol, tautan, dan badan halaman bukan kolom teks (papan angka tetap bisa diketik setelah mengetuk tombol)', () => {
    for (const target of [{ tagName: 'BUTTON' }, { tagName: 'A' }, { tagName: 'BODY' }, { tagName: 'INPUT', type: 'checkbox' }, { tagName: 'INPUT', type: 'button' }, null]) {
      expect(fokusDiKolomTeks(target)).toBe(false)
    }
    expect(tafsirTombolAngka(tombol('5', { target: { tagName: 'BUTTON' } }))).toEqual({ jenis: 'digit', nilai: '5' })
  })
})

describe('tanganiKeyboardAngka', () => {
  it('memanggil handler yang tepat dan mencegah aksi bawaan', () => {
    const h = handler()
    const e5 = tombol('5')
    expect(tanganiKeyboardAngka(e5, h)).toBe(true)
    expect(h.digit).toHaveBeenCalledWith('5')
    expect(e5.preventDefault).toHaveBeenCalled()
    const eb = tombol('Backspace')
    expect(tanganiKeyboardAngka(eb, h)).toBe(true)
    expect(h.hapus).toHaveBeenCalledTimes(1)
    const ee = tombol('Enter', { target: { tagName: 'BUTTON' } })
    expect(tanganiKeyboardAngka(ee, h)).toBe(true)
    expect(h.enter).toHaveBeenCalledTimes(1)
    expect(ee.preventDefault).toHaveBeenCalled() // Enter tidak ikut "mengklik" tombol yang sedang fokus
  })
  it('Enter tanpa handler enter dibiarkan (tidak dicegah)', () => {
    const h = { digit: vi.fn(), hapus: vi.fn() }
    const e = tombol('Enter')
    expect(tanganiKeyboardAngka(e, h)).toBe(false)
    expect(e.preventDefault).not.toHaveBeenCalled()
  })
  it('di kolom teks tidak ada handler yang dipanggil dan tidak ada yang dicegah', () => {
    const h = handler()
    for (const k of ['5', 'Backspace', 'Enter']) {
      const e = tombol(k, { target: { tagName: 'INPUT', type: 'text' } })
      expect(tanganiKeyboardAngka(e, h)).toBe(false)
      expect(e.preventDefault).not.toHaveBeenCalled()
    }
    expect(h.digit).not.toHaveBeenCalled()
    expect(h.hapus).not.toHaveBeenCalled()
    expect(h.enter).not.toHaveBeenCalled()
  })
})
