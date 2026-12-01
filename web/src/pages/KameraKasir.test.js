// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const BARANG = [
  { id: 'a1', nama: 'Kopi Sachet', kategori: 'Minuman', satuan: 'sachet', harga_jual: 1500, stok: 10, batas_minimum: 2, kode: ['8991234567890'] },
  { id: 'a2', nama: 'Teh Botol', kategori: 'Minuman', satuan: 'botol', harga_jual: 5000, stok: 0, batas_minimum: 2, kode: [] },
  { id: 'a3', nama: 'Gula Pasir', kategori: 'Sembako', satuan: 'kg', harga_jual: 17000, stok: 8, batas_minimum: 2, kode: [] },
]
const kamera = vi.hoisted(() => ({ buka: null, berhenti: vi.fn(), dibuka: 0 }))
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
vi.mock('vue-router', () => ({ useRouter: () => router, useRoute: () => ({ query: {} }) }))
vi.mock('../lib/api', () => ({
  panggil: vi.fn(async (aksi, data) => {
    if (aksi === 'ambilBarang') return { ok: true, data: { barang: BARANG.map((b) => ({ ...b, kode: [...b.kode] })) } }
    if (aksi === 'kaitkanKode') return { ok: true, data: { barang: { ...BARANG.find((b) => b.id === data.id_barang), kode: [data.kode] }, ulang: false } }
    return { ok: true, data: {} }
  }),
  aturPemantau: () => {},
}))
// Kamera palsu: tes menyuntik kode lewat kamera.buka.saatKode(...).
vi.mock('../lib/pindai', async (asli) => ({
  ...(await asli()),
  bunyiBip: vi.fn(),
  mulaiPindai: (o) => {
    kamera.buka = o
    kamera.dibuka++
    return { siap: Promise.resolve({ mesin: 'palsu' }), berhenti: kamera.berhenti, lampu: { ada: false, atur: async () => false } }
  },
}))

import Kasir from './Kasir.vue'
import { panggil } from '../lib/api'
import { useAuthStore } from '../stores/auth'
import { useKeranjangStore } from '../stores/keranjang'
import { useKoneksiStore } from '../stores/koneksi'

let w
beforeEach(() => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  localStorage.setItem('kp_tur_selesai', '1')
  panggil.mockClear()
  kamera.berhenti.mockClear()
  kamera.dibuka = 0
  router.push.mockClear()
})
afterEach(() => {
  w?.unmount()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
  localStorage.clear()
})
const pasang = async (peran = 'kasir') => {
  const pinia = createPinia()
  setActivePinia(pinia)
  Object.assign(useAuthStore(), { token: 't', peran, id: 'k1', nama: 'K' })
  w = mount(Kasir, { attachTo: document.body, global: { plugins: [pinia], stubs: { RouterLink: true, PitaStatus: true, PitaDemo: true, TurPemilik: true } } })
  await flushPromises()
}
const bukaKamera = async () => {
  document.body.querySelector('[data-testid=buka-pindai]').click()
  await flushPromises()
}
const pindai = async (kode) => {
  kamera.buka.saatKode(kode)
  await flushPromises()
}

describe('Kasir: pemindai kamera', () => {
  it('tombol kamera membuka lembar dan memulai pemindai; menutup lembar mematikan kamera', async () => {
    await pasang()
    expect(document.body.querySelector('[data-testid=lembar-pindai]')).toBeNull()
    expect(kamera.dibuka).toBe(0)
    await bukaKamera()
    expect(document.body.querySelector('[data-testid=lembar-pindai]')).toBeTruthy()
    expect(kamera.dibuka).toBe(1)
    ;[...document.body.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Selesai').click()
    await flushPromises()
    expect(document.body.querySelector('[data-testid=lembar-pindai]')).toBeNull()
    expect(kamera.berhenti).toHaveBeenCalled()
  })
  it('kode dikenal menambah satu ke keranjang tiap kali dan lembar tetap menyala', async () => {
    await pasang()
    await bukaKamera()
    await pindai('8991234567890')
    expect(useKeranjangStore().jumlahDari('a1')).toBe(1)
    await pindai('8991234567890')
    expect(useKeranjangStore().jumlahDari('a1')).toBe(2)
    expect(document.body.querySelector('[data-testid=lembar-pindai]')).toBeTruthy()
    expect(document.body.textContent).toContain('+1 Kopi Sachet')
  })
  it('aturan stok sama dengan mengetuk: barang habis tidak masuk keranjang untuk kasir', async () => {
    await pasang('kasir')
    await bukaKamera()
    await pindai('8991234567890')
    BARANG[1].kode = ['5550001112223']
    // barang a2 stok 0: dimuat ulang tidak perlu, cukup kode yang dikenal lewat salinan lokal
    const { useProdukStore } = await import('../stores/produk')
    useProdukStore().terapkanKode('a2', ['5550001112223'])
    await pindai('5550001112223')
    expect(useKeranjangStore().jumlahDari('a2')).toBe(0)
    expect(document.body.textContent).toContain('habis')
    BARANG[1].kode = []
  })
  it('kode asing menjeda pembacaan dan membuka panel; memilih barang mengaitkan lalu memasukkannya ke keranjang', async () => {
    await pasang()
    await bukaKamera()
    await pindai('5551230000')
    expect(document.body.querySelector('[data-testid=kode-baru]').textContent).toBe('5551230000')
    expect(kamera.buka.jeda()).toBe(true)
    // saat panel terbuka, kode lain tidak diproses
    await pindai('8991234567890')
    expect(useKeranjangStore().jumlah).toBe(0)
    ;[...document.body.querySelectorAll('[aria-label="Pilih barang"] button')].find((b) => b.textContent.includes('Gula Pasir')).click()
    await flushPromises()
    expect(panggil).toHaveBeenCalledWith('kaitkanKode', { id_barang: 'a3', kode: '5551230000' }, 't')
    expect(useKeranjangStore().jumlahDari('a3')).toBe(1)
    expect(kamera.buka.jeda()).toBe(false)
    await pindai('5551230000') // sekarang dikenal
    expect(useKeranjangStore().jumlahDari('a3')).toBe(2)
  })
  it('Lewati menutup panel dan pembacaan lanjut', async () => {
    await pasang()
    await bukaKamera()
    await pindai('5551230000')
    ;[...document.body.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Lewati').click()
    await flushPromises()
    expect(document.body.querySelector('[data-testid=kode-belum-dikenal]')).toBeNull()
    expect(kamera.buka.jeda()).toBe(false)
  })
  it('kasir tidak melihat "Tambah barang baru"; pemilik melihatnya dan dibawa ke Barang dengan kode itu', async () => {
    await pasang('kasir')
    await bukaKamera()
    await pindai('5551230000')
    expect(document.body.querySelector('[data-testid=kode-barang-baru]')).toBeNull()
    w.unmount()
    document.body.innerHTML = ''
    await pasang('pemilik')
    await bukaKamera()
    await pindai('5551230000')
    document.body.querySelector('[data-testid=kode-barang-baru]').click()
    await flushPromises()
    expect(router.push).toHaveBeenCalledWith({ path: '/barang', query: { kode: '5551230000' } })
    expect(document.body.querySelector('[data-testid=lembar-pindai]')).toBeNull()
  })
  it('offline: kode asing hanya diberi pesan, tanpa panel dan tanpa kaitkanKode', async () => {
    await pasang()
    await bukaKamera()
    useKoneksiStore().perangkatOnline = false
    await pindai('5551230000')
    expect(document.body.querySelector('[data-testid=kode-belum-dikenal]')).toBeNull()
    expect(document.body.textContent).toContain('butuh internet')
    expect(panggil.mock.calls.some((c) => c[0] === 'kaitkanKode')).toBe(false)
  })
  it('offline: kode dikenal tetap masuk keranjang (memakai salinan di HP)', async () => {
    await pasang()
    await bukaKamera()
    useKoneksiStore().perangkatOnline = false
    await pindai('8991234567890')
    expect(useKeranjangStore().jumlahDari('a1')).toBe(1)
  })
  it('teks yang bukan kode sah (misalnya alamat web dari QR) hanya diberi pesan', async () => {
    await pasang()
    await bukaKamera()
    await pindai('https://contoh.com/x y')
    expect(document.body.querySelector('[data-testid=kode-belum-dikenal]')).toBeNull()
    expect(document.body.textContent).toContain('Kode tidak bisa dipakai')
  })
  it('ketik kode manual di lembar bekerja seperti hasil pindai', async () => {
    await pasang()
    await bukaKamera()
    const isian = document.body.querySelector('[data-testid=pindai-manual]')
    isian.value = '8991234567890'
    isian.dispatchEvent(new Event('input', { bubbles: true }))
    await flushPromises()
    document.body.querySelector('[data-testid=lembar-pindai] form').dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()
    expect(useKeranjangStore().jumlahDari('a1')).toBe(1)
  })
})
