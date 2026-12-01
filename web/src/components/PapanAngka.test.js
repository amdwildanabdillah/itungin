// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PapanAngka from './PapanAngka.vue'

const tekan = (key, target = window) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
let wrapper
afterEach(() => wrapper?.unmount())

describe('PapanAngka: satu tombol keyboard = satu kejadian', () => {
  it('satu tombol angka menghasilkan tepat satu digit', () => {
    wrapper = mount(PapanAngka)
    tekan('5')
    expect(wrapper.emitted('digit')).toEqual([['5']])
  })
  it('satu Backspace menghasilkan tepat satu hapus', () => {
    wrapper = mount(PapanAngka)
    tekan('Backspace')
    expect(wrapper.emitted('hapus')).toHaveLength(1)
  })
  it('satu Enter menghasilkan tepat satu enter (hanya bila tangkapEnter)', () => {
    wrapper = mount(PapanAngka, { props: { tangkapEnter: true } })
    tekan('Enter')
    expect(wrapper.emitted('enter')).toHaveLength(1)
  })
  it('Enter tidak ditangkap bila tangkapEnter mati', () => {
    wrapper = mount(PapanAngka)
    const e = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true })
    window.dispatchEvent(e)
    expect(wrapper.emitted('enter')).toBeUndefined()
    expect(e.defaultPrevented).toBe(false)
  })
  it('mengetuk tombol layar tetap satu digit', async () => {
    wrapper = mount(PapanAngka)
    await wrapper.findAll('button').find((b) => b.text() === '7').trigger('click')
    expect(wrapper.emitted('digit')).toEqual([['7']])
  })
  it('tidak bereaksi saat nonaktif, saat keyboard dimatikan, atau saat fokus di kolom teks', () => {
    wrapper = mount(PapanAngka, { props: { nonaktif: true } })
    tekan('5')
    expect(wrapper.emitted('digit')).toBeUndefined()
    wrapper.unmount()
    wrapper = mount(PapanAngka, { props: { keyboard: false } })
    tekan('5')
    expect(wrapper.emitted('digit')).toBeUndefined()
    wrapper.unmount()
    wrapper = mount(PapanAngka)
    const kolom = document.createElement('input')
    document.body.appendChild(kolom)
    tekan('5', kolom)
    expect(wrapper.emitted('digit')).toBeUndefined()
    kolom.remove()
  })
  it('setelah dilepas tidak ada penangkap yang tersisa (tidak bocor)', () => {
    wrapper = mount(PapanAngka)
    const a = wrapper
    a.unmount()
    wrapper = mount(PapanAngka)
    tekan('3')
    expect(wrapper.emitted('digit')).toEqual([['3']])
    expect(a.emitted('digit')).toBeUndefined()
  })
})
