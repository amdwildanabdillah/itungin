import { describe, expect, it } from 'vitest'
import {
  STATUS, bentukPermintaan, buatEntri, jedaCoba, klasifikasiGalat, kuantitasTertunda, pesanTolak, ringkasAntrean, siapKirim,
  stokDenganAntrean, teksRincian, tertundaUntukShift, urutFifo, waktuJakarta,
} from './antrean'

const item = [
  { id: 'a', nama: 'Mi Goreng', harga_jual: 3500, jumlah: 2 },
  { id: 'b', nama: 'Teh Botol', harga_jual: 5000, jumlah: 1 },
]
const dasar = { id: 'T1', akun: { id: 'k1', nama: 'Kasir 1' }, shiftId: 's1', metode: 'tunai', item, diterima: 20000, sekarangMs: Date.UTC(2026, 10, 29, 2, 30, 0) }

describe('waktuJakarta / jedaCoba', () => {
  it('waktu Jakarta berformat server (+07:00)', () => {
    expect(waktuJakarta(Date.UTC(2026, 10, 29, 2, 30, 5))).toBe('2026-11-29T09:30:05+07:00')
    expect(waktuJakarta(Date.UTC(2026, 10, 29, 17, 0, 0))).toBe('2026-11-30T00:00:00+07:00')
  })
  it('jeda naik bertahap dan dibatasi 5 menit', () => {
    expect([1, 2, 3, 4, 5, 6, 50].map(jedaCoba)).toEqual([5000, 15000, 45000, 120000, 300000, 300000, 300000])
    expect(jedaCoba(0)).toBe(5000)
  })
})

describe('buatEntri', () => {
  it('tunai: total, uang diterima, dan kembalian bilangan bulat', () => {
    const e = buatEntri(dasar)
    expect(e).toMatchObject({ id: 'T1', akun_id: 'k1', akun_nama: 'Kasir 1', shift_id: 's1', metode: 'tunai', total: 12000, diterima: 20000, kembalian: 8000, status: STATUS.MENUNGGU, percobaan: 0, luring: false })
    expect(e.waktu).toBe('2026-11-29T09:30:00+07:00')
    expect(e.item).toEqual([
      { id_barang: 'a', nama: 'Mi Goreng', harga_jual: 3500, jumlah: 2 },
      { id_barang: 'b', nama: 'Teh Botol', harga_jual: 5000, jumlah: 1 },
    ])
  })
  it('QRIS: diterima = total, tanpa kembalian, dan tidak pernah ditandai luring', () => {
    const e = buatEntri({ ...dasar, metode: 'qris', diterima: undefined, luring: true })
    expect(e).toMatchObject({ diterima: 12000, kembalian: 0, luring: false })
  })
  it('penanda luring dan izin stok minus dibawa apa adanya', () => {
    const e = buatEntri({ ...dasar, luring: true, izinStokMinus: true })
    expect(e.luring).toBe(true)
    expect(e.izinStokMinus).toBe(true)
  })
})

describe('bentukPermintaan', () => {
  it('memuat id, penanda antrean, waktu, shift, dan total di layar; tanpa harga per barang', () => {
    const p = bentukPermintaan(buatEntri({ ...dasar, luring: true }))
    expect(p).toEqual({
      id: 'T1', antrean: true, waktu_klien: '2026-11-29T09:30:00+07:00', id_shift_klien: 's1', total_klien: 12000, metode: 'tunai',
      item: [{ id_barang: 'a', jumlah: 2 }, { id_barang: 'b', jumlah: 1 }], izinStokMinus: false, luring: true, diterima: 20000,
    })
  })
  it('QRIS tidak mengirim uang diterima', () => {
    expect('diterima' in bentukPermintaan(buatEntri({ ...dasar, metode: 'qris' }))).toBe(false)
  })
})

describe('urutFifo / siapKirim', () => {
  const e = (id, dibuat_ms, o = {}) => ({ ...buatEntri({ ...dasar, id, sekarangMs: dibuat_ms }), ...o })
  it('urut dari yang paling lama, id sebagai pembeda', () => {
    expect(urutFifo([e('c', 30), e('a', 10), e('b', 10)]).map((x) => x.id)).toEqual(['a', 'b', 'c'])
  })
  it('hanya milik akun itu, berstatus menunggu, dan sudah lewat jeda', () => {
    expect(siapKirim(e('a', 1), 100, 'k1')).toBe(true)
    expect(siapKirim(e('a', 1), 100, 'k2')).toBe(false)
    expect(siapKirim(e('a', 1, { status: STATUS.DITOLAK }), 100, 'k1')).toBe(false)
    expect(siapKirim(e('a', 1, { status: STATUS.MENGIRIM }), 100, 'k1')).toBe(false)
    expect(siapKirim(e('a', 1, { coba_lagi_ms: 500 }), 100, 'k1')).toBe(false)
    expect(siapKirim(e('a', 1, { coba_lagi_ms: 500 }), 500, 'k1')).toBe(true)
  })
})

describe('klasifikasiGalat / pesanTolak', () => {
  it('menggolongkan jawaban server', () => {
    expect(klasifikasiGalat({ jaringan: true })).toBe('jaringan')
    expect(klasifikasiGalat({ ok: false, galat: 'Tidak berhak' })).toBe('token')
    expect(klasifikasiGalat({ ok: false, galat: 'Server sibuk. Coba lagi.' })).toBe('sementara')
    expect(klasifikasiGalat({ ok: false, galat: 'Galat server' })).toBe('sementara')
    expect(klasifikasiGalat({ ok: false, jaringan: false, kodeJaringan: 'balasan', galat: 'x' })).toBe('sementara')
    expect(klasifikasiGalat({ ok: false, galat: 'Harga berubah', data: { kode: 'harga' } })).toBe('tolak')
  })
  it('pesan penolakan menyebut kedua total, stok, dan sebab lain dalam bahasa biasa', () => {
    expect(pesanTolak({ data: { kode: 'harga', totalKlien: 12000, totalServer: 13000 } })).toBe('Harga berubah: di layar Rp12.000, di server Rp13.000.')
    expect(pesanTolak({ data: { kode: 'stok', kurang: [{ nama: 'Roti', stok: 0, jumlah: 1 }] } })).toContain('Roti (stok 0, diminta 1)')
    expect(pesanTolak({ data: { kode: 'shift' } })).toMatch(/Shift/)
    expect(pesanTolak({ galat: 'Alasan lain' })).toBe('Alasan lain')
  })
})

describe('stok di layar = stok server - penjualan yang belum terkirim', () => {
  const barang = [{ id: 'a', stok: 10 }, { id: 'b', stok: 5 }, { id: 'c', stok: 7 }]
  const entri = [buatEntri({ ...dasar, id: 'x' }), buatEntri({ ...dasar, id: 'y', item: [item[0]] })]
  it('mengurangi hanya barang yang ada di antrean, tanpa mengubah daftar asli', () => {
    const hasil = stokDenganAntrean(barang, entri)
    expect(hasil).toEqual([{ id: 'a', stok: 6 }, { id: 'b', stok: 4 }, { id: 'c', stok: 7 }])
    expect(barang[0].stok).toBe(10)
  })
  it('entri ditolak tidak mengurangi (server belum mencatatnya)', () => {
    const ditolak = { ...entri[0], status: STATUS.DITOLAK }
    expect(kuantitasTertunda([ditolak])).toEqual({})
    expect(stokDenganAntrean(barang, [ditolak])).toEqual(barang)
  })
  it('entri yang sedang dikirim masih dikurangkan, dan stok boleh minus di layar', () => {
    const kirim = { ...entri[0], status: STATUS.MENGIRIM }
    expect(kuantitasTertunda([kirim])).toEqual({ a: 2, b: 1 })
    expect(stokDenganAntrean([{ id: 'a', stok: 1 }], [kirim])[0].stok).toBe(-1)
  })
})

describe('ringkasAntrean / tertundaUntukShift / teksRincian', () => {
  const k1 = buatEntri({ ...dasar, id: '1' })
  const k1kirim = { ...buatEntri({ ...dasar, id: '2' }), status: STATUS.MENGIRIM }
  const k1tolak = { ...buatEntri({ ...dasar, id: '3' }), status: STATUS.DITOLAK, galat: 'Harga berubah' }
  const lain = buatEntri({ ...dasar, id: '4', akun: { id: 'k2', nama: 'Rina' } })
  it('menghitung per status dan menyebut pemilik lain tanpa mencampurnya', () => {
    expect(ringkasAntrean([k1, k1kirim, k1tolak, lain], 'k1')).toEqual({ menunggu: 1, mengirim: 1, ditolak: 1, milikLain: 1, namaLain: ['Rina'], tertunda: 2 })
  })
  it('shift hanya ditahan oleh penjualan yang menunggu atau mengirim', () => {
    expect(tertundaUntukShift([k1, k1kirim, k1tolak], 's1')).toBe(2)
    expect(tertundaUntukShift([k1, k1kirim, k1tolak], 'lain')).toBe(0)
  })
  it('teks salin rincian cukup untuk mencatat ulang', () => {
    const t = teksRincian(k1tolak)
    expect(t).toContain('Mi Goreng x 2 @ Rp3.500')
    expect(t).toContain('Total di layar: Rp12.000')
    expect(t).toContain('Diterima: Rp20.000, kembalian Rp8.000')
    expect(t).toContain('Alasan ditolak: Harga berubah')
  })
})
