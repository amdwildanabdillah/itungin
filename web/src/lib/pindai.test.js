import { describe, expect, it, vi } from 'vitest'
import { FORMAT_PINDAI, mulaiPindai, penyaringKode, pilihMesin } from './pindai'
import { cocokKodePindai } from './kode'

const tunggu = (ms = 0) => new Promise((r) => setTimeout(r, ms))

function aliranPalsu({ torch = false } = {}) {
  const trek = { stop: vi.fn(), getCapabilities: () => (torch ? { torch: true } : {}), applyConstraints: vi.fn(async () => {}) }
  return { trek, getTracks: () => [trek], getVideoTracks: () => [trek] }
}
const videoPalsu = () => ({ readyState: 4, srcObject: null, muted: false, play: vi.fn(async () => {}), pause: vi.fn(), setAttribute: vi.fn() })
const dokumenPalsu = () => {
  const d = { visibilityState: 'visible', pendengar: {} }
  d.addEventListener = (n, f) => (d.pendengar[n] = f)
  d.removeEventListener = (n) => delete d.pendengar[n]
  return d
}

describe('penyaringKode', () => {
  it('mengabaikan kode yang sama dalam 1,5 detik dan menerima kode lain', () => {
    let t = 0
    const f = penyaringKode(1500, () => t)
    expect(f('A')).toBe(true)
    t = 500
    expect(f('A')).toBe(false)
    expect(f('B')).toBe(true)
    t = 1900 // 1,4 detik sejak terakhir terlihat: masih diabaikan
    expect(f('A')).toBe(false)
    t = 3500 // 1,6 detik sejak terakhir terlihat
    expect(f('A')).toBe(true)
  })
})

describe('pilihMesin', () => {
  const semua = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code']
  function BD(didukung, deteksi = async () => [{ rawValue: '123' }, { rawValue: '' }]) {
    return class {
      static getSupportedFormats = async () => didukung
      constructor(o) {
        BD.dibuat = o
      }
      detect = deteksi
    }
  }
  it('memakai BarcodeDetector bawaan bila formatnya lengkap, dan tidak memuat cadangan', async () => {
    const muat = vi.fn()
    const m = await pilihMesin({ BD: BD(semua), muat })
    expect(m.nama).toBe('bawaan')
    expect(muat).not.toHaveBeenCalled()
    expect(BD.dibuat.formats).toEqual(FORMAT_PINDAI)
    expect(await m.deteksi({})).toEqual(['123']) // nilai kosong dibuang
  })
  it('hanya meminta format yang didukung', async () => {
    await pilihMesin({ BD: BD(['ean_13', 'ean_8', 'upc_a', 'code_128', 'code_39', 'itf']), muat: vi.fn() })
    expect(BD.dibuat.formats).not.toContain('qr_code')
  })
  it('pindah ke cadangan bila format wajib kurang, tidak ada BarcodeDetector, atau bawaan galat', async () => {
    const cadangan = { buatDeteksi: vi.fn(async () => async () => ['X']) }
    for (const opsi of [{ BD: BD(['qr_code']) }, { BD: undefined }, { BD: class { static getSupportedFormats = async () => { throw new Error('x') } } }]) {
      const m = await pilihMesin({ ...opsi, muat: async () => cadangan })
      expect(m.nama).toBe('cadangan')
      expect(await m.deteksi({})).toEqual(['X'])
    }
  })
  it('galat jenis "mesin" bila cadangan gagal dimuat (offline dan belum pernah dipakai)', async () => {
    await expect(pilihMesin({ BD: undefined, muat: async () => { throw new Error('offline') } })).rejects.toMatchObject({ jenis: 'mesin' })
  })
})

describe('mulaiPindai', () => {
  function siapkan(ekstra = {}) {
    const aliran = aliranPalsu(ekstra.aliran)
    const video = videoPalsu()
    const dokumen = dokumenPalsu()
    const media = { getUserMedia: vi.fn(async () => aliran) }
    let bingkai = [['111']]
    const mesin = { nama: 'bawaan', deteksi: vi.fn(async () => bingkai.shift() ?? []) }
    const saatKode = vi.fn()
    const saatBerhenti = vi.fn()
    const p = mulaiPindai({ video, saatKode, saatBerhenti, media, dokumen, pilih: async () => mesin, jedaMs: 1, ...ekstra.opsi })
    return { aliran, video, dokumen, media, mesin, saatKode, saatBerhenti, p, isi: (b) => (bingkai = b) }
  }

  it('meminta kamera belakang tanpa audio, memutar video, dan melaporkan kode terbaca', async () => {
    const s = siapkan()
    const r = await s.p.siap
    expect(r.mesin).toBe('bawaan')
    expect(s.media.getUserMedia).toHaveBeenCalledWith({ video: { facingMode: { ideal: 'environment' } }, audio: false })
    expect(s.video.srcObject).toBe(s.aliran)
    expect(s.video.play).toHaveBeenCalled()
    await tunggu(20)
    expect(s.saatKode).toHaveBeenCalledWith('111')
    s.p.berhenti()
  })
  it('kode sama beruntun hanya dilaporkan sekali', async () => {
    const s = siapkan()
    s.isi([['222'], ['222'], ['222']])
    await s.p.siap
    await tunggu(30)
    expect(s.saatKode).toHaveBeenCalledTimes(1)
    s.p.berhenti()
  })
  it('berhenti mematikan semua trek kamera dan putaran', async () => {
    const s = siapkan()
    await s.p.siap
    s.p.berhenti()
    expect(s.aliran.trek.stop).toHaveBeenCalled()
    expect(s.video.srcObject).toBe(null)
    s.isi([['333']])
    await tunggu(20)
    expect(s.saatKode).not.toHaveBeenCalledWith('333')
  })
  it('berhenti sebelum kamera siap tetap mematikan aliran yang datang belakangan', async () => {
    const aliran = aliranPalsu()
    let beres
    const media = { getUserMedia: () => new Promise((r) => (beres = r)) }
    const p = mulaiPindai({ video: videoPalsu(), saatKode: vi.fn(), media, dokumen: dokumenPalsu(), pilih: async () => ({ nama: 'x', deteksi: async () => [] }) })
    p.berhenti()
    beres(aliran)
    await p.siap
    expect(aliran.trek.stop).toHaveBeenCalled()
  })
  it('jeda menahan pembacaan tanpa mematikan kamera', async () => {
    let jeda = true
    const s = siapkan({ opsi: { jeda: () => jeda } })
    await s.p.siap
    await tunggu(20)
    expect(s.saatKode).not.toHaveBeenCalled()
    expect(s.aliran.trek.stop).not.toHaveBeenCalled()
    jeda = false
    await tunggu(20)
    expect(s.saatKode).toHaveBeenCalledWith('111')
    s.p.berhenti()
  })
  it('mematikan kamera saat tab disembunyikan dan memberi tahu', async () => {
    const s = siapkan()
    await s.p.siap
    s.dokumen.visibilityState = 'hidden'
    s.dokumen.pendengar.visibilitychange()
    expect(s.aliran.trek.stop).toHaveBeenCalled()
    expect(s.saatBerhenti).toHaveBeenCalledWith('latar')
  })
  it('tombol lampu hanya ada bila perangkat mendukung torch', async () => {
    const a = siapkan({ aliran: { torch: true } })
    await a.p.siap
    expect(a.p.lampu.ada).toBe(true)
    expect(await a.p.lampu.atur(true)).toBe(true)
    expect(a.aliran.trek.applyConstraints).toHaveBeenCalledWith({ advanced: [{ torch: true }] })
    a.p.berhenti()
    const b = siapkan()
    await b.p.siap
    expect(b.p.lampu.ada).toBe(false)
    b.p.berhenti()
  })
  it('galat izin, tak ada kamera, dan kamera gagal punya jenis masing-masing', async () => {
    for (const [nama, jenis] of [['NotAllowedError', 'izin'], ['NotFoundError', 'tak-ada'], ['AbortError', 'kamera']]) {
      const media = { getUserMedia: async () => { throw Object.assign(new Error('x'), { name: nama }) } }
      const p = mulaiPindai({ video: videoPalsu(), saatKode: vi.fn(), media, dokumen: dokumenPalsu() })
      await expect(p.siap).rejects.toMatchObject({ jenis })
    }
    const p = mulaiPindai({ video: videoPalsu(), saatKode: vi.fn(), media: undefined, dokumen: dokumenPalsu() })
    await expect(p.siap).rejects.toMatchObject({ jenis: 'tak-ada' })
  })
  it('galat mesin mematikan kamera yang sudah terlanjur menyala', async () => {
    const aliran = aliranPalsu()
    const p = mulaiPindai({ video: videoPalsu(), saatKode: vi.fn(), media: { getUserMedia: async () => aliran }, dokumen: dokumenPalsu(), pilih: async () => { throw Object.assign(new Error('x'), { jenis: 'mesin' }) } })
    await expect(p.siap).rejects.toMatchObject({ jenis: 'mesin' })
    expect(aliran.trek.stop).toHaveBeenCalled()
  })
})

describe('cocokKodePindai', () => {
  const barang = [{ id: '1', kode: ['0123456789012'] }, { id: '2', kode: ['999888777666'] }, { id: '3', kode: ['ITG-ABC234'] }]
  it('cocok persis tanpa membedakan huruf besar kecil', () => {
    expect(cocokKodePindai(barang, 'itg-abc234')?.id).toBe('3')
  })
  it('UPC-A 12 angka cocok dengan EAN-13 berawalan 0, dan sebaliknya', () => {
    expect(cocokKodePindai(barang, '123456789012')?.id).toBe('1')
    expect(cocokKodePindai(barang, '0999888777666')?.id).toBe('2')
  })
  it('tidak cocok bila tak ada', () => {
    expect(cocokKodePindai(barang, '5555555555555')).toBeUndefined()
    expect(cocokKodePindai(barang, '')).toBeUndefined()
  })
})
