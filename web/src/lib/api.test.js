import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aturPemantau, panggil } from './api'

const pemantau = { sukses: vi.fn(), gagal: vi.fn() }
beforeEach(() => {
  pemantau.sukses.mockClear()
  pemantau.gagal.mockClear()
  aturPemantau(pemantau)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('panggil', () => {
  it('jawaban JSON: diteruskan, bukan jaringan, dan koneksi dicatat tersambung', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => ({ ok: true, data: { a: 1 }, galat: null }) })))
    const r = await panggil('x', {}, 't')
    expect(r).toMatchObject({ ok: true, data: { a: 1 }, jaringan: false })
    expect(pemantau.sukses).toHaveBeenCalledTimes(1)
    expect(pemantau.gagal).not.toHaveBeenCalled()
  })
  it('jaringan putus: jaringan true, kode putus, dan dicatat gagal', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    const r = await panggil('x')
    expect(r).toMatchObject({ ok: false, jaringan: true, kodeJaringan: 'putus' })
    expect(pemantau.gagal).toHaveBeenCalledTimes(1)
  })
  it('macet melewati batas waktu: dibatalkan, kode macet', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn((_u, o) => new Promise((_s, tolak) => o.signal.addEventListener('abort', () => tolak(Object.assign(new Error('x'), { name: 'AbortError' }))))))
    const p = panggil('x', {}, '', { batasMs: 5000 })
    await vi.advanceTimersByTimeAsync(5001)
    const r = await p
    expect(r).toMatchObject({ ok: false, jaringan: true, kodeJaringan: 'macet' })
    expect(r.galat).toMatch(/terlalu lama/)
  })
  it('server menjawab tetapi bukan JSON: ada jawaban, bukan "tidak ada koneksi"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => { throw new SyntaxError('Unexpected token <') } })))
    const r = await panggil('x')
    expect(r).toMatchObject({ ok: false, jaringan: false, kodeJaringan: 'balasan' })
    expect(pemantau.sukses).toHaveBeenCalledTimes(1)
  })
  it('PIN dan token tidak pernah masuk ke pesan galat', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    const r = await panggil('masuk', { pin: '482916' }, 'rahasia-token')
    expect(JSON.stringify(r)).not.toMatch(/482916|rahasia-token/)
  })
  it('permintaan POST text/plain berisi aksi, token, dan data', async () => {
    const f = vi.fn(async () => ({ json: async () => ({ ok: true }) }))
    vi.stubGlobal('fetch', f)
    await panggil('buatTransaksi', { id: 'T1' }, 'tok')
    const [, opsi] = f.mock.calls[0]
    expect(opsi.method).toBe('POST')
    expect(opsi.headers['Content-Type']).toMatch(/^text\/plain/)
    expect(JSON.parse(opsi.body)).toEqual({ aksi: 'buatTransaksi', token: 'tok', data: { id: 'T1' } })
  })
})
