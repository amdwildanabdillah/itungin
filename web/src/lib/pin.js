export const PANJANG_PIN = 6

export function tambahDigit(pin, digit) {
  if (!/^\d$/.test(digit) || pin.length >= PANJANG_PIN) return pin
  return pin + digit
}

export function hapusDigit(pin) {
  return pin.slice(0, -1)
}

// Sisa detik penahanan, dibulatkan ke atas, tidak pernah negatif.
export function sisaDetik(sampaiMs, sekarangMs) {
  return Math.max(0, Math.ceil((sampaiMs - sekarangMs) / 1000))
}
