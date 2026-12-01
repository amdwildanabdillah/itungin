// Validasi akun kasir di sisi layar. Aturan sama dengan server (Kasir.gs, Auth.gs); server tetap yang memutuskan.
export const BATAS_NAMA_KASIR = 30
export const PANJANG_PIN = 6

const rapikan = (t) => String(t ?? '').replace(/\s+/g, ' ').trim()

// Semua angka sama (111111) atau berurutan naik atau turun (123456, 654321).
export function pinLemah(pin) {
  if (!/^\d+$/.test(pin) || pin.length < 2) return false
  const d = pin.split('').map(Number)
  const sama = d.every((x) => x === d[0])
  const naik = d.every((x, i) => i === 0 || x - d[i - 1] === 1)
  const turun = d.every((x, i) => i === 0 || x - d[i - 1] === -1)
  return sama || naik || turun
}

// Pesan galat untuk PIN baru, atau '' bila boleh. modeDemo = true melewati aturan PIN lemah.
export function pesanPinBaru(pin, ulang, modeDemo = false) {
  if (!/^\d{6}$/.test(pin)) return `PIN harus ${PANJANG_PIN} angka`
  if (!modeDemo && pinLemah(pin)) return 'PIN terlalu mudah ditebak. Jangan pakai angka sama atau berurutan'
  if (ulang !== undefined && pin !== ulang) return 'Kedua PIN tidak sama'
  return ''
}

export function pesanNamaKasir(nama, namaLain = []) {
  const n = rapikan(nama)
  if (!n) return 'Nama wajib diisi'
  if (n.length > BATAS_NAMA_KASIR) return `Maksimal ${BATAS_NAMA_KASIR} huruf`
  if (n.toLowerCase() === 'pemilik') return 'Nama itu dicadangkan. Pilih nama lain'
  if (namaLain.some((x) => x.toLowerCase() === n.toLowerCase())) return 'Nama sudah dipakai kasir lain'
  return ''
}
