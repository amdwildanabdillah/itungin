// Kode barang (barcode kemasan atau kode buatan sendiri). Aturan sama dengan server (KodeBarang.gs, Impor.gs).
export const MAKS_KODE = 5
export const RE_KODE = /^[A-Za-z0-9._-]{3,40}$/

const awalanRumus = (t) => /^[=+\-@\t\r]/.test(t)

// Satu kode dari kolom isian: pesan galat, atau '' bila sah. `ada` = kode yang sudah dipegang barang itu.
export function pesanKode(teks, ada = []) {
  const k = String(teks ?? '').trim()
  if (!k) return 'Isi kodenya dulu'
  if (awalanRumus(k)) return 'Kode tidak boleh diawali = + - atau @'
  if (!RE_KODE.test(k)) return 'Kode 3 sampai 40 karakter: huruf, angka, titik, garis bawah, strip'
  if (ada.some((x) => x.toLowerCase() === k.toLowerCase())) return 'Kode ini sudah ada di barang ini'
  if (ada.length >= MAKS_KODE) return `Paling banyak ${MAKS_KODE} kode per barang`
  return ''
}

// Barang yang salah satu kodenya sama persis dengan `teks` (tanpa membedakan huruf besar kecil), atau undefined.
export function cocokKode(barang, teks) {
  const k = String(teks ?? '').trim().toLowerCase()
  if (!k) return undefined
  return barang.find((b) => (b.kode || []).some((x) => x.toLowerCase() === k))
}

// Teks yang pantas dianggap kode yang belum dikenal: sah sebagai kode dan memuat angka, supaya kata biasa
// ("kopi") yang kebetulan tidak ketemu tidak memunculkan panel kode.
export function mungkinKode(teks) {
  const k = String(teks ?? '').trim()
  return RE_KODE.test(k) && !awalanRumus(k) && /\d/.test(k)
}

// Kode hasil pindai kamera: sama dengan cocokKode, ditambah kesetaraan EAN-13 berawalan 0 dengan UPC-A 12 angka
// (mesin pemindai berbeda melaporkannya dengan salah satu bentuk).
export function cocokKodePindai(barang, teks) {
  const k = String(teks ?? '').trim()
  return (
    cocokKode(barang, k) ||
    (/^\d{12}$/.test(k) ? cocokKode(barang, '0' + k) : undefined) ||
    (/^0\d{12}$/.test(k) ? cocokKode(barang, k.slice(1)) : undefined)
  )
}
