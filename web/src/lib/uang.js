// Uang selalu bilangan bulat rupiah. Tidak ada desimal.
export function formatRupiah(nilai) {
  if (!Number.isInteger(nilai)) throw new TypeError('Uang harus bilangan bulat rupiah')
  const mutlak = String(Math.abs(nilai)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return (nilai < 0 ? '-Rp' : 'Rp') + mutlak
}
