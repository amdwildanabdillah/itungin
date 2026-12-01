// Pembaca dan penulis CSV tanpa dependensi. Murni (tanpa Vue/DOM) supaya bisa dipakai skrip uji.

export const BATAS_BYTE = 1024 * 1024 // 1 MB per berkas

// Berkas dari Excel Indonesia sering bukan UTF-8 (Windows-1252). UTF-8 yang tidak sah dibaca sebagai Windows-1252.
export function dekodeBerkas(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  try {
    return { teks: new TextDecoder('utf-8', { fatal: true }).decode(bytes), peringatan: '' }
  } catch {
    return {
      teks: new TextDecoder('windows-1252').decode(bytes),
      peringatan: 'Berkas bukan UTF-8. Dibaca sebagai Windows-1252; periksa huruf beraksen di pratinjau.',
    }
  }
}

// Pemisah dipilih dari baris pertama (di luar tanda kutip): yang paling sering muncul di antara ; , dan tab.
export function deteksiPemisah(teks) {
  const hitung = { ';': 0, ',': 0, '\t': 0 }
  let kutip = false
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i]
    if (c === '"') kutip = !kutip
    else if (!kutip && (c === '\n' || c === '\r')) break
    else if (!kutip && c in hitung) hitung[c]++
  }
  let terbaik = ','
  let maks = 0
  for (const p of [';', '\t', ',']) {
    if (hitung[p] > maks) {
      maks = hitung[p]
      terbaik = p
    }
  }
  return terbaik
}

// Mengembalikan { pemisah, baris: string[][] }. BOM dibuang; kutip ganda dan baris baru di dalam sel didukung;
// baris yang seluruh selnya kosong dilewati.
export function bacaCsv(teksMasuk, pemisahPaksa) {
  const teks = teksMasuk.charCodeAt(0) === 0xfeff ? teksMasuk.slice(1) : teksMasuk
  const pemisah = pemisahPaksa || deteksiPemisah(teks)
  const baris = []
  let sel = ''
  let row = []
  let kutip = false
  const akhirSel = () => {
    row.push(sel)
    sel = ''
  }
  const akhirBaris = () => {
    akhirSel()
    if (row.some((x) => x.trim() !== '')) baris.push(row)
    row = []
  }
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i]
    if (kutip) {
      if (c === '"') {
        if (teks[i + 1] === '"') {
          sel += '"'
          i++
        } else kutip = false
      } else sel += c
      continue
    }
    if (c === '"' && sel === '') {
      kutip = true
    } else if (c === pemisah) akhirSel()
    else if (c === '\n') akhirBaris()
    else if (c === '\r') {
      if (teks[i + 1] === '\n') i++
      akhirBaris()
    } else sel += c
  }
  if (sel !== '' || row.length) akhirBaris()
  return { pemisah, baris }
}

const perluKutip = (s, pemisah) => s.includes(pemisah) || s.includes('"') || s.includes('\n') || s.includes('\r')

// Menulis CSV: pemisah `;` dan BOM bawaan (dibuka benar di Excel Indonesia). Sel diubah jadi teks lebih dulu.
export function buatCsv(baris, { pemisah = ';', bom = true } = {}) {
  const isi = baris
    .map((r) =>
      r
        .map((v) => {
          const s = v === null || v === undefined ? '' : String(v)
          return perluKutip(s, pemisah) ? `"${s.replace(/"/g, '""')}"` : s
        })
        .join(pemisah),
    )
    .join('\r\n')
  return (bom ? '﻿' : '') + isi + '\r\n'
}

// Angka rupiah dari sel. Titik = pemisah ribuan, "Rp" dan spasi dibuang, koma desimal hanya boleh bernilai nol.
// Mengembalikan { nilai } (bilangan bulat >= 0) atau { galat }. Sel kosong: { kosong: true }.
export function bacaRupiah(teks) {
  let s = String(teks ?? '')
    .replace(/[\s ]/g, '')
    .replace(/^rp\.?/i, '')
  if (s === '') return { kosong: true }
  const koma = /,(\d*)$/.exec(s)
  if (koma) {
    if (/[1-9]/.test(koma[1])) return { galat: 'Uang harus bilangan bulat rupiah (tanpa sen)' }
    s = s.slice(0, koma.index)
  }
  if (!/^\d+$/.test(s) && !/^\d{1,3}(\.\d{3})+$/.test(s)) return { galat: 'Angka tidak dikenal' }
  const nilai = Number(s.replace(/\./g, ''))
  if (!Number.isSafeInteger(nilai)) return { galat: 'Angka terlalu besar' }
  return { nilai }
}

// Unduh teks sebagai berkas (hanya di peramban).
export function unduhTeks(namaBerkas, teks, tipe = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([teks], { type: tipe }))
  const a = document.createElement('a')
  a.href = url
  a.download = namaBerkas
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
