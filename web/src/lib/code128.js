// Encoder Code 128 buatan sendiri (tanpa dependensi). Dipilih karena dibaca semua pemindai dan BarcodeDetector.
// Himpunan B untuk teks (ASCII 32 sampai 126), himpunan C untuk deretan angka (dua angka per simbol, jauh lebih pendek).

// Pola 107 simbol: lebar 6 unsur (batang, spasi, batang, spasi, batang, spasi), jumlah 11 modul. Indeks 106 = penutup (7 unsur, 13 modul).
const POLA = (
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 ' +
  '123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 ' +
  '232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 ' +
  '313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 ' +
  '111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 ' +
  '114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'
).split(' ')

const START_B = 104
const START_C = 105
const KE_B = 100
const KE_C = 99
const PENUTUP = 106

const adaAngka = (t, i) => {
  let n = 0
  while (i + n < t.length && t.charCodeAt(i + n) >= 48 && t.charCodeAt(i + n) <= 57) n++
  return n
}

// Teks yang bisa dikodekan: ASCII 32 sampai 126, tidak kosong.
export function bisaCode128(teks) {
  return typeof teks === 'string' && teks.length > 0 && /^[\x20-\x7e]+$/.test(teks)
}

// Nilai simbol (tanpa angka pemeriksa dan penutup) untuk `teks`, dengan peralihan himpunan B dan C seperlunya.
export function simbolCode128(teks) {
  if (!bisaCode128(teks)) throw new Error('Teks tidak bisa dijadikan Code 128')
  const nilai = []
  let i = 0
  let mode
  const awal = adaAngka(teks, 0)
  if (awal >= 4) {
    if (awal % 2 === 0) {
      nilai.push(START_C)
      mode = 'C'
    } else {
      nilai.push(START_B, teks.charCodeAt(0) - 32, KE_C) // satu angka di B supaya sisanya berpasangan
      mode = 'C'
      i = 1
    }
  } else {
    nilai.push(START_B)
    mode = 'B'
  }
  while (i < teks.length) {
    if (mode === 'B') {
      const n = adaAngka(teks, i)
      if (n >= 4) {
        if (n % 2) nilai.push(teks.charCodeAt(i++) - 32)
        nilai.push(KE_C)
        mode = 'C'
        continue
      }
      nilai.push(teks.charCodeAt(i++) - 32)
    } else if (adaAngka(teks, i) >= 2) {
      nilai.push(Number(teks.slice(i, i + 2)))
      i += 2
    } else {
      nilai.push(KE_B)
      mode = 'B'
    }
  }
  return nilai
}

// Batang kode: { modul: jumlah modul total (tanpa zona tenang), batang: [{ x, lebar }] dalam satuan modul }.
export function code128(teks) {
  const nilai = simbolCode128(teks)
  let jumlah = nilai[0]
  for (let k = 1; k < nilai.length; k++) jumlah += nilai[k] * k
  const semua = [...nilai, jumlah % 103, PENUTUP]
  const batang = []
  let x = 0
  for (const v of semua) {
    const pola = POLA[v]
    for (let j = 0; j < pola.length; j++) {
      const w = Number(pola[j])
      if (j % 2 === 0) batang.push({ x, lebar: w })
      x += w
    }
  }
  return { modul: x, batang }
}

// Path SVG (satu elemen) untuk batang, tinggi `tinggi`. Dipakai sebagai <path d=... /> di dalam viewBox 0 0 modul tinggi.
export function pathCode128(b, tinggi = 1) {
  return b.batang.map((s) => `M${s.x} 0h${s.lebar}v${tinggi}h-${s.lebar}z`).join('')
}
