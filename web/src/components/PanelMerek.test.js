// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PanelMerek from './PanelMerek.vue'
import TataLetakMasuk from './TataLetakMasuk.vue'
import paket from '../../package.json'

describe('panel merek (layar lebar)', () => {
  const w = mount(PanelMerek)
  it('disembunyikan di layar kecil dan tampil sebagai kolom di 1024 px ke atas, setinggi layar, berlatar biru', () => {
    const k = w.find('[data-testid=panel-merek]').classes()
    expect(k).toEqual(expect.arrayContaining(['hidden', 'lg:flex', 'h-dvh', 'bg-blue']))
  })
  it('memuat logo, judul besar, tiga poin, ilustrasi SVG, dan versi di bawah', () => {
    expect(w.find('img').exists()).toBe(true)
    expect(w.find('h2').text()).toBe('Kasir dan stok, beres di Google Sheet-mu')
    expect(w.findAll('li')).toHaveLength(3)
    expect(w.find('[data-testid=ilustrasi-merek]').element.tagName.toLowerCase()).toBe('svg')
    expect(w.text()).toContain(`Itungin v${paket.version} · dibuat oleh Vixel Creative`)
  })
  it('tata letak: dua kolom hanya di lg, formulir di kolom kanan', () => {
    const t = mount(TataLetakMasuk, { slots: { default: '<p id="isi">formulir</p>' } })
    expect(t.classes()).toEqual(expect.arrayContaining(['lg:grid', 'lg:grid-cols-2']))
    expect(t.find('[data-testid=panel-merek]').exists()).toBe(true)
    expect(t.find('#isi').exists()).toBe(true)
  })
})
