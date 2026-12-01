// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const kamera = vi.hoisted(() => ({ opsi: null, siap: null, lampu: { ada: false, atur: async () => true }, berhenti: vi.fn() }))
vi.mock('../lib/pindai', () => ({
  mulaiPindai: (o) => {
    kamera.opsi = o
    return { siap: kamera.siap, berhenti: kamera.berhenti, lampu: kamera.lampu }
  },
}))
import LembarPindai from './LembarPindai.vue'

let w
beforeEach(() => {
  kamera.berhenti.mockClear()
  kamera.siap = Promise.resolve({ mesin: 'palsu' })
  kamera.lampu = { ada: false, atur: async () => true }
})
afterEach(() => {
  w?.unmount()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})
const pasang = async (props = { buka: true }) => {
  w = mount(LembarPindai, { props, attachTo: document.body })
  await flushPromises()
}
const teks = () => document.body.textContent

describe('LembarPindai', () => {
  it('tidak menyalakan kamera sebelum dibuka; membuka menyalakan, menutup mematikan', async () => {
    await pasang({ buka: false })
    expect(kamera.opsi).toBeNull()
    await w.setProps({ buka: true })
    await flushPromises()
    expect(kamera.opsi).toBeTruthy()
    expect(teks()).toContain('Arahkan kamera')
    await w.setProps({ buka: false })
    expect(kamera.berhenti).toHaveBeenCalled()
  })
  it('izin ditolak: pesan jelas dan kolom ketik manual tetap ada', async () => {
    kamera.siap = Promise.reject(Object.assign(new Error('Izin kamera ditolak. Izinkan kamera di pengaturan peramban, atau ketik kodenya.'), { jenis: 'izin' }))
    kamera.siap.catch(() => {})
    await pasang()
    expect(document.body.querySelector('[role=alert]').textContent).toContain('Izin kamera ditolak')
    expect(document.body.querySelector('[data-testid=pindai-manual]')).toBeTruthy()
  })
  it('ketik kode manual mengirim kode (dirapikan) dan mengosongkan isian', async () => {
    await pasang()
    const isian = document.body.querySelector('[data-testid=pindai-manual]')
    isian.value = '  ABC-123  '
    isian.dispatchEvent(new Event('input', { bubbles: true }))
    await flushPromises()
    document.body.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()
    expect(w.emitted('kode')[0]).toEqual(['ABC-123'])
    expect(isian.value).toBe('')
  })
  it('kode dari pemindai diteruskan; jeda dibaca lewat fungsi yang mengikuti prop', async () => {
    await pasang({ buka: true, jeda: false })
    kamera.opsi.saatKode('XYZ-1')
    expect(w.emitted('kode')[0]).toEqual(['XYZ-1'])
    expect(kamera.opsi.jeda()).toBe(false)
    await w.setProps({ jeda: true })
    expect(kamera.opsi.jeda()).toBe(true)
  })
  it('tombol lampu hanya muncul bila perangkat mendukung', async () => {
    await pasang()
    expect(teks()).not.toContain('Nyalakan lampu')
    w.unmount()
    document.body.innerHTML = ''
    kamera.lampu = { ada: true, atur: vi.fn(async () => true) }
    await pasang()
    const t = [...document.body.querySelectorAll('button')].find((b) => b.textContent.includes('Nyalakan lampu'))
    t.click()
    await flushPromises()
    expect(kamera.lampu.atur).toHaveBeenCalledWith(true)
    expect(teks()).toContain('Matikan lampu')
  })
  it('aplikasi pindah ke latar: pesan dan tombol coba lagi menyalakan ulang', async () => {
    await pasang()
    kamera.opsi.saatBerhenti('latar')
    await flushPromises()
    expect(teks()).toContain('Kamera dimatikan')
    kamera.opsi = null
    ;[...document.body.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Coba lagi').click()
    await flushPromises()
    expect(kamera.opsi).toBeTruthy()
  })
})
