import { beforeEach, describe, expect, it, vi } from 'vitest'
import { STATUS, buatEntri } from './antrean'
import { AWALAN, penyimpananMemori } from './simpanLokal'
import { buatSinkron } from './sinkron'

const item = [{ id: 'a', nama: 'Mi', harga_jual: 3500, jumlah: 2 }]
const buat = (id, ms, akun = 'k1', o = {}) => ({ ...buatEntri({ id, akun: { id: akun, nama: akun }, shiftId: 's1', metode: 'tunai', item, diterima: 10000, sekarangMs: ms }), ...o })
let p
let waktu
const ok = (id) => ({ ok: true, data: { transaksi: { id, nomor: 'TRX-' + id }, stok: { a: 1 } }, jaringan: false })
const tulis = async (...daftar) => {
  for (const e of daftar) await p.simpan(AWALAN.antrean + e.id, e)
}
const ada = async () => (await p.semua(AWALAN.antrean)).sort((a, b) => a.dibuat_ms - b.dibuat_ms)

beforeEach(() => {
  p = penyimpananMemori()
  waktu = 1_000_000
})
const sinkron = (kirim, extra = {}) => buatSinkron({ penyimpanan: p, kirim, akunId: () => 'k1', sekarang: () => waktu, ...extra })

describe('sinkron', () => {
  it('mengirim FIFO, menghapus yang terkirim, dan melapor ke saatSukses', async () => {
    await tulis(buat('b', 20), buat('a', 10), buat('c', 30))
    const urut = []
    const kirim = vi.fn(async (req) => (urut.push(req.id), ok(req.id)))
    const saatSukses = vi.fn()
    const h = await sinkron(kirim, { saatSukses }).jalankan()
    expect(urut).toEqual(['a', 'b', 'c'])
    expect(h).toMatchObject({ terkirim: 3, ditolak: 0, berhenti: '' })
    expect(await ada()).toEqual([])
    expect(saatSukses).toHaveBeenCalledTimes(3)
    expect(saatSukses.mock.calls[0][1].transaksi.nomor).toBe('TRX-a')
  })

  it('jaringan putus: berhenti, entri tetap menunggu dan tidak hilang, dengan jeda sebelum coba lagi', async () => {
    await tulis(buat('a', 10), buat('b', 20))
    const kirim = vi.fn(async () => ({ ok: false, jaringan: true, galat: 'Tidak ada koneksi. Coba lagi.' }))
    const h = await sinkron(kirim).jalankan()
    expect(h.berhenti).toBe('jaringan')
    expect(kirim).toHaveBeenCalledTimes(1) // sisanya tidak dicoba: pasti gagal juga
    const sisa = await ada()
    expect(sisa.map((e) => e.status)).toEqual([STATUS.MENUNGGU, STATUS.MENUNGGU])
    expect(sisa[0].percobaan).toBe(1)
    expect(sisa[0].coba_lagi_ms).toBe(waktu + 5000)
    expect(sisa[1].coba_lagi_ms).toBe(waktu + 5000) // seluruh antrean ikut menunggu, bukan hanya yang gagal
    // sebelum jeda habis tidak dikirim lagi
    expect((await sinkron(kirim).jalankan()).terkirim).toBe(0)
    expect(kirim).toHaveBeenCalledTimes(1)
    // setelah jeda habis dicoba lagi dan berhasil, urutannya tetap FIFO
    waktu += 6000
    const urut = []
    await sinkron(async (r) => (urut.push(r.id), ok(r.id))).jalankan()
    expect(urut).toEqual(['a', 'b'])
    expect(await ada()).toEqual([])
  })

  it('balasan hilang lalu kirim ulang: id yang sama dikirim lagi, hasil "ulang" tetap dihapus sekali', async () => {
    await tulis(buat('a', 10))
    let n = 0
    const kirim = vi.fn(async (req) => (++n === 1 ? { ok: false, jaringan: true, kodeJaringan: 'macet' } : { ok: true, data: { transaksi: { id: req.id, nomor: 'TRX-1' }, ulang: true, stok: {} } }))
    await sinkron(kirim).jalankan()
    waktu += 6000
    const h = await sinkron(kirim).jalankan()
    expect(h.terkirim).toBe(1)
    expect(kirim.mock.calls.map(([r]) => r.id)).toEqual(['a', 'a'])
    expect(await ada()).toEqual([])
  })

  it('token habis: jeda tanpa mengubah antrean, memanggil saatToken, dan lanjut setelah masuk lagi', async () => {
    await tulis(buat('a', 10), buat('b', 20))
    const saatToken = vi.fn()
    const h = await sinkron(async () => ({ ok: false, galat: 'Tidak berhak', jaringan: false }), { saatToken }).jalankan()
    expect(h.berhenti).toBe('token')
    expect(saatToken).toHaveBeenCalledTimes(1)
    const sisa = await ada()
    expect(sisa).toHaveLength(2)
    expect(sisa[0]).toMatchObject({ status: STATUS.MENUNGGU, coba_lagi_ms: 0 })
    const h2 = await sinkron(async (r) => ok(r.id)).jalankan()
    expect(h2.terkirim).toBe(2)
  })

  it('penolakan server: entri ditandai ditolak dengan alasan, tetap tersimpan, dan yang berikutnya tetap dikirim', async () => {
    await tulis(buat('a', 10), buat('b', 20))
    const kirim = async (r) => (r.id === 'a' ? { ok: false, jaringan: false, galat: 'Harga berubah', data: { kode: 'harga', totalKlien: 7000, totalServer: 8000 } } : ok(r.id))
    const h = await sinkron(kirim).jalankan()
    expect(h).toMatchObject({ terkirim: 1, ditolak: 1 })
    const sisa = await ada()
    expect(sisa).toHaveLength(1)
    expect(sisa[0]).toMatchObject({ id: 'a', status: STATUS.DITOLAK, kode: 'harga' })
    expect(sisa[0].galat).toBe('Harga berubah: di layar Rp7.000, di server Rp8.000.')
    // entri ditolak tidak pernah dikirim ulang otomatis
    const kirim2 = vi.fn(async (r) => ok(r.id))
    await sinkron(kirim2).jalankan()
    expect(kirim2).not.toHaveBeenCalled()
    expect(await ada()).toHaveLength(1)
  })

  it('server sibuk: dicoba ulang dengan jeda, dan setelah terlalu sering ditandai ditolak (tidak hilang diam-diam)', async () => {
    await tulis(buat('a', 10))
    const sibuk = vi.fn(async () => ({ ok: false, jaringan: false, galat: 'Server sibuk. Coba lagi.' }))
    for (let i = 1; i <= 4; i++) {
      const h = await sinkron(sibuk).jalankan()
      expect(h.berhenti).toBe('sementara')
      waktu += 400_000
    }
    const h = await sinkron(sibuk).jalankan()
    expect(h.ditolak).toBe(1)
    const [e] = await ada()
    expect(e).toMatchObject({ status: STATUS.DITOLAK, percobaan: 5 })
    expect(e.galat).toMatch(/Server gagal berulang kali/)
  })

  it('hanya mengirim milik akun yang masuk; milik akun lain tidak disentuh', async () => {
    await tulis(buat('a', 10, 'k1'), buat('x', 5, 'k2'))
    const urut = []
    await sinkron(async (r) => (urut.push(r.id), ok(r.id))).jalankan()
    expect(urut).toEqual(['a'])
    const sisa = await ada()
    expect(sisa.map((e) => e.id)).toEqual(['x'])
    expect(sisa[0].status).toBe(STATUS.MENUNGGU)
  })

  it('tanpa akun masuk tidak mengirim apa pun', async () => {
    await tulis(buat('a', 10))
    const kirim = vi.fn()
    const h = await buatSinkron({ penyimpanan: p, kirim, akunId: () => '', sekarang: () => waktu }).jalankan()
    expect(h.berhenti).toBe('tanpa-akun')
    expect(kirim).not.toHaveBeenCalled()
  })

  it('entri yang tertinggal "mengirim" (aplikasi dimatikan di tengah kirim) kembali dikirim', async () => {
    await tulis(buat('a', 10, 'k1', { status: STATUS.MENGIRIM }))
    const kirim = vi.fn(async (r) => ok(r.id))
    const h = await sinkron(kirim).jalankan()
    expect(h.terkirim).toBe(1)
    expect(kirim).toHaveBeenCalledTimes(1)
  })

  it('dua panggilan bersamaan berbagi satu putaran: setiap entri dikirim tepat satu kali', async () => {
    await tulis(buat('a', 10), buat('b', 20))
    const kirim = vi.fn(async (r) => {
      await new Promise((s) => setTimeout(s, 5))
      return ok(r.id)
    })
    const s = sinkron(kirim)
    const [h1, h2] = await Promise.all([s.jalankan(), s.jalankan()])
    expect(h1).toBe(h2)
    expect(kirim).toHaveBeenCalledTimes(2)
  })

  it('permintaan yang dikirim membawa penanda antrean dan waktu penjualan asli', async () => {
    await tulis(buat('a', 10, 'k1', { luring: true }))
    const kirim = vi.fn(async (r) => ok(r.id))
    await sinkron(kirim).jalankan()
    expect(kirim.mock.calls[0][0]).toMatchObject({ id: 'a', antrean: true, waktu_klien: expect.stringMatching(/\+07:00$/), id_shift_klien: 's1', total_klien: 7000, luring: true })
  })
})
