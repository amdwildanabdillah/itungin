import { QRIS_MAKS_BYTE, URUTAN_SISI, ukuranSkala } from './qris'

// Bagian kanvas: hanya berjalan di browser. Mengembalikan { blob, dataUrl, byte, jenis, lebar, tinggi }.
function keBlob(kanvas, jenis, kualitas) {
  return new Promise((selesai) => kanvas.toBlob(selesai, jenis, kualitas))
}

function keDataUrl(blob) {
  return new Promise((selesai, gagal) => {
    const r = new FileReader()
    r.onload = () => selesai(r.result)
    r.onerror = () => gagal(new Error('Gambar tidak bisa dibaca'))
    r.readAsDataURL(blob)
  })
}

async function gambarDari(file) {
  if (!file || !/^image\//.test(file.type)) throw new Error('Pilih berkas gambar (PNG atau JPEG)')
  try {
    return await createImageBitmap(file)
  } catch {
    throw new Error('Gambar tidak bisa dibuka. Coba berkas PNG atau JPEG lain')
  }
}

function gambarKe(bmp, sisi) {
  const { lebar, tinggi } = ukuranSkala(bmp.width, bmp.height, sisi)
  const k = document.createElement('canvas')
  k.width = lebar
  k.height = tinggi
  const c = k.getContext('2d')
  c.fillStyle = '#ffffff' // latar putih: QR transparan tetap terbaca
  c.fillRect(0, 0, lebar, tinggi)
  c.drawImage(bmp, 0, 0, lebar, tinggi)
  return { kanvas: k, lebar, tinggi }
}

// PNG dulu (tajam untuk QR) dari ukuran besar ke kecil; JPEG hanya bila PNG tidak muat.
export async function perkecilGambar(file) {
  const bmp = await gambarDari(file)
  const percobaan = [
    ...URUTAN_SISI.map((sisi) => ({ sisi, jenis: 'image/png' })),
    ...[0.9, 0.8, 0.7].map((kualitas) => ({ sisi: 400, jenis: 'image/jpeg', kualitas })),
  ]
  for (const p of percobaan) {
    const { kanvas, lebar, tinggi } = gambarKe(bmp, p.sisi)
    const blob = await keBlob(kanvas, p.jenis, p.kualitas)
    if (blob && blob.size <= QRIS_MAKS_BYTE) {
      return { blob, dataUrl: await keDataUrl(blob), byte: blob.size, jenis: p.jenis, lebar, tinggi }
    }
  }
  throw new Error('Gambar terlalu rumit untuk diperkecil sampai 45 KB. Potong gambar supaya hanya berisi kode QR, lalu coba lagi')
}
