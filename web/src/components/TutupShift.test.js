// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('../lib/api', () => ({ panggil: vi.fn(async () => ({ ok: false, galat: 'x', jaringan: false })), aturPemantau: () => {} }))
import TutupShift from './TutupShift.vue'

const tekan = (key) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
const shift = { id: 's1', nama_kasir: 'Kasir 1', modal_awal: 100000, berjalan: { jumlah: 1, batal: 0, tunai: 19000, qris: 0, seharusnya: 119000 } }
let wrapper
const pasang = () => {
  setActivePinia(createPinia())
  wrapper = mount(TutupShift, { props: { shift }, attachTo: document.body, global: { plugins: [createPinia()] } })
}
afterEach(() => wrapper?.unmount())

describe('Tutup shift: keyboard fisik, satu tombol = satu kejadian', () => {
  it('kolom laci kosong terlihat kosong, dan Seharusnya/Selisih belum muncul', () => {
    pasang()
    expect(wrapper.text()).toContain('Isi hitungan laci')
    expect(wrapper.text()).not.toContain('Seharusnya di laci')
    expect(wrapper.text()).not.toContain('Selisih')
  })
  it('satu angka = satu digit, bukan dua', async () => {
    pasang()
    tekan('5')
    await flushPromises()
    expect(wrapper.text()).toContain('Rp5')
    expect(wrapper.text()).not.toContain('Rp55')
  })
  it('angka 0 yang diketik dihitung sebagai terisi, dan satu Backspace mengosongkannya lagi', async () => {
    pasang()
    tekan('0')
    await flushPromises()
    expect(wrapper.text()).toContain('Seharusnya di laci')
    tekan('Backspace')
    await flushPromises()
    expect(wrapper.text()).toContain('Isi hitungan laci')
  })
  it('satu Backspace menghapus satu digit', async () => {
    pasang()
    for (const k of '1234') tekan(k)
    await flushPromises()
    expect(wrapper.text()).toContain('Rp1.234')
    tekan('Backspace')
    await flushPromises()
    expect(wrapper.text()).toContain('Rp123')
    expect(wrapper.text()).not.toContain('Rp12 ')
  })
  it('Enter saat kosong menampilkan galat sekali; Enter saat terisi membuka konfirmasi tepat satu dialog', async () => {
    pasang()
    tekan('Enter')
    await flushPromises()
    expect(wrapper.text()).toContain('Isi uang tunai yang ada di laci (isi 0 bila kosong).')
    for (const k of '119000') tekan(k)
    await flushPromises()
    tekan('Enter')
    await flushPromises()
    expect(document.querySelectorAll('[role=dialog]')).toHaveLength(1)
    // saat konfirmasi terbuka papan di bawahnya diam
    tekan('9')
    tekan('Backspace')
    tekan('Enter')
    await flushPromises()
    expect(document.querySelectorAll('[role=dialog]')).toHaveLength(1)
    expect(wrapper.text()).toContain('Rp119.000')
  })
})
