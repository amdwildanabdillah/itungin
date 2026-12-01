import { formatRupiah } from './uang'
import { jamDari } from './tanggal'

// Selisih = uang laci yang dihitung - yang seharusnya ada (modal awal + total tunai selesai di shift itu).
export function hitungLaci(seharusnya, tunaiHitung) {
  const selisih = tunaiHitung - seharusnya
  return { seharusnya, selisih, arah: selisih === 0 ? 'pas' : selisih > 0 ? 'lebih' : 'kurang' }
}

export function teksSelisih(selisih) {
  if (selisih === 0) return 'Pas'
  return selisih > 0 ? `Lebih ${formatRupiah(selisih)}` : `Kurang ${formatRupiah(-selisih)}`
}

// Catatan wajib bila uang laci tidak sama dengan hitungan sistem.
export const perluCatatan = (selisih) => selisih !== 0

export function labelBuka(shift) {
  const jam = jamDari(shift.buka)
  return shift.kemarin ? `Dibuka kemarin pukul ${jam}` : `Dibuka pukul ${jam}`
}

// Catatan untuk transaksi yang dibatalkan setelah shiftnya ditutup (angka shift sudah dibekukan).
export function teksKoreksi(koreksi) {
  const bagian = []
  if (koreksi.tunai) bagian.push(`tunai ${koreksi.tunai > 0 ? '+' : '-'}${formatRupiah(Math.abs(koreksi.tunai))}`)
  if (koreksi.qris) bagian.push(`QRIS ${koreksi.qris > 0 ? '+' : '-'}${formatRupiah(Math.abs(koreksi.qris))}`)
  return `Ada perubahan setelah shift ditutup (${bagian.join(', ')}). Angka shift di atas tidak diubah.`
}
