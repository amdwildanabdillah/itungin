// Memperkecil gambar QRIS di browser sebelum diunggah. Target sekitar 45 KB supaya data URL (sekitar 1,33x) muat di
// bawah batas 100 KB per entri cache server. Bagian murni di sini diuji; bagian kanvas ada di qrisGambar.js.
export const QRIS_MAKS_BYTE = 45 * 1024
// Sisi terpanjang yang dicoba berurutan, dari yang paling tajam.
export const URUTAN_SISI = [640, 544, 464, 400, 340, 288, 240]

// Skala ke dalam kotak sisi x sisi tanpa pernah memperbesar. Hasil bilangan bulat minimal 1.
export function ukuranSkala(lebar, tinggi, sisi) {
  const skala = Math.min(1, sisi / Math.max(lebar, tinggi))
  return { lebar: Math.max(1, Math.round(lebar * skala)), tinggi: Math.max(1, Math.round(tinggi * skala)) }
}

export function formatUkuran(byte) {
  return byte < 1024 ? `${byte} B` : `${(byte / 1024).toFixed(byte < 10240 ? 1 : 0).replace('.', ',')} KB`
}

// Ukuran data URL base64 (prefiks 'data:...;base64,' ikut dihitung).
export function panjangDataUrl(byte, jenis = 'image/png') {
  return `data:${jenis};base64,`.length + Math.ceil(byte / 3) * 4
}
