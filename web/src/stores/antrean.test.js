// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { buatEntri } from '../lib/antrean'
import { penyimpananMemori } from '../lib/simpanLokal'

const gudang = vi.hoisted(() => ({ penyimpanan: null, persisten: true }))
vi.mock('../lib/gudang', () => ({
  get penyimpanan() { return gudang.penyimpanan },
  get persisten() { return gudang.persisten },
  siapkanGudang: async () => true,
}))
const panggil = vi.hoisted(() => vi.fn())
vi.mock('../lib/api', () => ({ panggil, aturPemantau: () => {} }))

import { useAntreanStore } from './antrean'
import { useAuthStore } from './auth'
import { useProdukStore } from './produk'

const entri = (id) =>
  buatEntri({ id, akun: { id: 'a1', nama: 'Kasir 1' }, shiftId: 's1', metode: 'tunai', diterima: 20000, item: [{ id: 'b1', nama: 'Kopi', harga_jual: 5000, jumlah: 2 }] })

let antrean, produk
beforeEach(async () => {
  gudang.penyimpanan = penyimpananMemori()
  gudang.persisten = true
  panggil.mockReset()
  setActivePinia(createPinia())
  const auth = useAuthStore()
  Object.assign(auth, { token: 't', id: 'a1', nama: 'Kasir 1', peran: 'kasir' })
  antrean = useAntreanStore()
  produk = useProdukStore()
  produk.dasar = [{ id: 'b1', nama: 'Kopi', stok: 10, harga_jual: 5000 }]
  await antrean.muat()
})

describe('store antrean', () => {
  it('stok di layar langsung berkurang walau server belum menjawab, lalu mengikuti stok server setelah terkirim', async () => {
    let selesai
    panggil.mockReturnValue(new Promise((r) => (selesai = r)))
    await antrean.tambah(entri('x1'))
    await vi.waitFor(() => expect(panggil).toHaveBeenCalledTimes(1))
    expect(produk.barang[0].stok).toBe(8)
    selesai({ ok: true, data: { transaksi: { nomor: 'TRX-1' }, stok: { b1: 8 } } })
    await vi.waitFor(() => expect(antrean.entri.length).toBe(0))
    expect(antrean.nomorSelesai.x1).toBe('TRX-1')
    expect(produk.barang[0].stok).toBe(8)
    expect(panggil.mock.calls[0][1]).toMatchObject({ id: 'x1', antrean: true, total_klien: 10000 })
  })

  it('jaringan putus: entri tetap ada dan tidak terkirim dua kali', async () => {
    panggil.mockResolvedValue({ ok: false, galat: 'Tidak tersambung', jaringan: true })
    await antrean.tambah(entri('x2'))
    await vi.waitFor(() => expect(panggil).toHaveBeenCalled())
    await vi.waitFor(() => expect(antrean.sedangMengirim).toBe(false))
    expect(antrean.entri.map((e) => e.id)).toEqual(['x2'])
    expect(produk.barang[0].stok).toBe(8)
  })

  it('ditolak server: entri tetap terlihat dan tidak mengurangi stok layar; buang menghapusnya', async () => {
    panggil.mockResolvedValue({ ok: false, galat: 'Stok tidak cukup', data: { kode: 'stok', kurang: [{ nama: 'Kopi', stok: 0, jumlah: 2 }] } })
    await antrean.tambah(entri('x3'))
    await vi.waitFor(() => expect(antrean.entri[0]?.status).toBe('ditolak'))
    expect(produk.barang[0].stok).toBe(10)
    await antrean.buang('x3')
    expect(antrean.entri).toEqual([])
  })

  it('tanpa penyimpanan lokal yang tahan lama, tambah melempar galat (dialog memakai jalur langsung)', async () => {
    gudang.persisten = false
    await expect(antrean.tambah(entri('x4'))).rejects.toThrow()
  })
})
