// Keyboard fisik untuk papan angka (PapanAngka): 0-9 mengisi, Backspace menghapus, Enter menekan tombol utama.
// Tidak pernah menangkap tombol saat fokus ada di kolom isian teks, supaya mengetik catatan atau pencarian tetap normal.

const JENIS_BUKAN_TEKS = new Set(['button', 'checkbox', 'radio', 'submit', 'reset', 'file', 'image', 'range', 'color'])

// true bila `target` adalah tempat orang mengetik (input teks, textarea, select, contenteditable).
export function fokusDiKolomTeks(target) {
  if (!target) return false
  if (target.isContentEditable) return true
  const tag = String(target.tagName || '').toUpperCase()
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag === 'INPUT') return !JENIS_BUKAN_TEKS.has(String(target.type || 'text').toLowerCase())
  return false
}

// Menerjemahkan KeyboardEvent menjadi { jenis: 'digit', nilai } | { jenis: 'hapus' } | { jenis: 'enter' } | null.
export function tafsirTombolAngka(e) {
  if (!e || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return null
  if (fokusDiKolomTeks(e.target)) return null
  if (/^[0-9]$/.test(e.key)) return e.repeat ? null : { jenis: 'digit', nilai: e.key }
  if (e.key === 'Backspace') return { jenis: 'hapus' } // boleh diulang saat ditahan
  if (e.key === 'Enter') return e.repeat ? null : { jenis: 'enter' }
  return null
}

// Memanggil handler yang sesuai. Mengembalikan true bila tombol ditangani. Enter hanya ditangani bila ada handler `enter`;
// preventDefault mencegah tombol yang sedang fokus ikut "diklik" oleh Enter.
export function tanganiKeyboardAngka(e, { digit, hapus, enter } = {}) {
  const t = tafsirTombolAngka(e)
  if (!t) return false
  if (t.jenis === 'digit' && digit) digit(t.nilai)
  else if (t.jenis === 'hapus' && hapus) hapus()
  else if (t.jenis === 'enter' && enter) enter()
  else return false
  e.preventDefault?.()
  return true
}
