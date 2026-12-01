// Aturan isian angka di seluruh aplikasi. Satu tempat supaya mengetik dan menempel (paste) berperilaku sama.

// Hanya digit 0-9 (ASCII). Huruf, simbol, spasi, titik, koma, dan angka bergaya lain dibuang, lalu dipotong ke `maks` digit.
export function saringAngka(teks, maks = Infinity) {
  return String(teks ?? '').replace(/[^0-9]/g, '').slice(0, maks)
}

// Menolak karakter bukan angka SEBELUM masuk ke kolom (pasang di @beforeinput). Tempelan ditangani tempelAngkaKe.
export function cegahKarakterBukanAngka(e) {
  if (e.inputType === 'insertFromPaste' || !String(e.inputType || '').startsWith('insert')) return false
  if (e.data && /[^0-9]/.test(e.data)) {
    e.preventDefault()
    return true
  }
  return false
}

// Tempelan campuran ("Rp 1.250.000,-") disaring jadi digit, disisipkan di posisi kursor, dan tetap dibatasi `maks`.
// Mengembalikan nilai baru kolom (pemanggil mengabarkannya ke v-model).
export function tempelAngkaKe(e, maks) {
  e.preventDefault()
  const el = e.target
  const sisip = saringAngka(e.clipboardData?.getData('text') ?? '')
  const a = el.selectionStart ?? el.value.length
  const b = el.selectionEnd ?? a
  const baru = saringAngka(el.value.slice(0, a) + sisip + el.value.slice(b), maks)
  el.value = baru
  const pos = Math.min(baru.length, a + sisip.length)
  el.setSelectionRange?.(pos, pos)
  return baru
}
