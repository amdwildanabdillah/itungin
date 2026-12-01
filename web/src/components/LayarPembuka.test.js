// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import LayarPembuka from './LayarPembuka.vue'

const atur = ({ mandiri = true, kurangiGerak = false } = {}) => {
  window.matchMedia = (q) => ({ matches: q.includes('standalone') ? mandiri : q.includes('reduced-motion') ? kurangiGerak : false })
}
let w
beforeEach(() => {
  vi.useFakeTimers()
  sessionStorage.clear()
})
afterEach(() => {
  w?.unmount()
  vi.useRealTimers()
})
const pasang = async () => {
  w = mount(LayarPembuka)
  await nextTick()
}

describe('layar pembuka (komponen)', () => {
  it('di peramban biasa tidak tampil', async () => {
    atur({ mandiri: false })
    await pasang()
    expect(w.find('[data-testid=layar-pembuka]').exists()).toBe(false)
  })
  it('dari ikon: tampil logo dan nama, tidak menangkap sentuhan, hilang dalam 1 detik', async () => {
    atur()
    await pasang()
    const el = w.find('[data-testid=layar-pembuka]')
    expect(el.exists()).toBe(true)
    expect(el.text()).toContain('Itungin')
    expect(decodeURIComponent(el.find('img').attributes('src'))).toContain('#2f5bff') // logo Itungin (svg biru)
    expect(el.classes()).toContain('pointer-events-none') // tombol Masuk di bawahnya tetap bisa diketuk
    expect(el.classes()).toContain('pembuka-gerak')
    await vi.advanceTimersByTimeAsync(999)
    expect(w.find('[data-testid=layar-pembuka]').exists()).toBe(false)
  })
  it('hormati prefers-reduced-motion: tanpa kelas animasi dan lebih singkat', async () => {
    atur({ kurangiGerak: true })
    await pasang()
    const el = w.find('[data-testid=layar-pembuka]')
    expect(el.classes()).not.toContain('pembuka-gerak')
    await vi.advanceTimersByTimeAsync(650)
    expect(w.find('[data-testid=layar-pembuka]').exists()).toBe(false)
  })
  it('hanya sekali per sesi buka', async () => {
    atur()
    await pasang()
    await vi.advanceTimersByTimeAsync(1000)
    w.unmount()
    await pasang() // dibuka lagi dalam sesi yang sama (misalnya pindah halaman penuh)
    expect(w.find('[data-testid=layar-pembuka]').exists()).toBe(false)
  })
})
