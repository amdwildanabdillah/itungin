// Ringkasan riwayat: transaksi batal tidak dihitung ke total.
export function ringkasRiwayat(transaksi) {
  let selesai = 0
  let batal = 0
  let total = 0
  for (const t of transaksi) {
    if (t.status === 'batal') batal++
    else {
      selesai++
      total += t.total
    }
  }
  return { selesai, batal, total }
}
