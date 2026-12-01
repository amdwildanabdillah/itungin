// Pustaka cadangan pemindai (M9.3): @zxing/library, dimuat malas oleh pindai.js lewat import().
// File ini dan pustakanya TIDAK boleh diimpor secara statis dari kode lain (dijaga tes ukuran bundel), dan chunk-nya
// dikeluarkan dari precache service worker (vite.config.js); ia tersimpan lewat runtime cache saat pertama dipakai.
import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from '@zxing/library'

const FORMAT = [
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.ITF,
  BarcodeFormat.QR_CODE,
]
const LEBAR_MAKS = 800 // bingkai dikecilkan: cukup tajam untuk barcode, jauh lebih ringan di iPhone lama

// `keras`: TRY_HARDER mencari lebih teliti (miring, buram) tetapi sekitar 20 kali lebih lambat pada bingkai tanpa kode
// (diukur: 13 ms lawan 298 ms per bingkai 640x480 di laptop; iPhone lama jauh lebih lambat). Karena itu pembaca cepat dipakai
// tiap bingkai dan pembaca teliti hanya tiap bingkai ke-5.
function buatPembaca(keras = false) {
  const hints = new Map()
  hints.set(DecodeHintType.POSSIBLE_FORMATS, FORMAT)
  if (keras) hints.set(DecodeHintType.TRY_HARDER, true)
  const pembaca = new MultiFormatReader()
  pembaca.setHints(hints)
  return pembaca
}

const pembacaCepat = buatPembaca(false)

// Baca satu gambar keabuan (Uint8ClampedArray lebar*tinggi). Mengembalikan teks kode, atau '' bila tidak ada.
export function bacaKelabu(kelabu, lebar, tinggi, pembaca = pembacaCepat) {
  try {
    const bitmap = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(kelabu, lebar, tinggi)))
    return pembaca.decodeWithState(bitmap).getText()
  } catch {
    return '' // NotFoundException dan sejenisnya: tidak ada kode di bingkai ini
  }
}

// Fungsi pendeteksi untuk satu elemen <video>: menggambar bingkai ke kanvas, ubah ke keabuan, baca.
export async function buatDeteksi() {
  const cepat = buatPembaca(false)
  const teliti = buatPembaca(true)
  let bingkai = 0
  const kanvas = document.createElement('canvas')
  const konteks = kanvas.getContext('2d', { willReadFrequently: true })
  return async (video) => {
    const vw = video.videoWidth
    const vh = video.videoHeight
    if (!vw || !vh) return []
    const skala = Math.min(1, LEBAR_MAKS / vw)
    const w = Math.round(vw * skala)
    const h = Math.round(vh * skala)
    kanvas.width = w
    kanvas.height = h
    konteks.drawImage(video, 0, 0, w, h)
    const { data } = konteks.getImageData(0, 0, w, h)
    const kelabu = new Uint8ClampedArray(w * h)
    for (let i = 0, j = 0; j < kelabu.length; i += 4, j++) kelabu[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8
    const teks = bacaKelabu(kelabu, w, h, cepat) || (++bingkai % 5 === 0 ? bacaKelabu(kelabu, w, h, teliti) : '')
    return teks ? [teks] : []
  }
}
