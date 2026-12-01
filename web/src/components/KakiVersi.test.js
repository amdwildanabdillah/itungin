// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import KakiVersi from './KakiVersi.vue'
import paket from '../../package.json'

describe('kaki versi', () => {
  it('menampilkan nama produk, versi dari package.json, dan Vixel Creative', () => {
    const w = mount(KakiVersi)
    expect(w.text()).toBe(`Itungin v${paket.version} · dibuat oleh Vixel Creative`)
  })
})
