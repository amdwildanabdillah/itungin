import { describe, expect, it, vi } from 'vitest'
import { BATAS_BARIS, amankanSel, bacaTabel, bagi, barisKirim, csvBermasalah, csvEkspor, kirimImpor, periksa, ringkasan, templatCsv } from './impor'
import { bacaCsv } from './csv'

const B = (o) => ({ id: 'id-' + o.nama, kategori: '', satuan: 'pcs', harga_jual: 1000, harga_modal: 500, stok: 10, batas_minimum: 0, aktif: true, kode: [], ...o })
const ADA = [
  B({ nama: 'Kopi Susu', kategori: 'Minuman', kode: ['8991111'], stok: 20 }),
  B({ nama: 'Teh Botol', harga_jual: 5000, harga_modal: 3500, kode: ['8992222', 'TEH-1'] }),
  B({ nama: 'Gula', id: 'id-gula1' }),
  B({ nama: 'gula', id: 'id-gula2' }), // nama kembar di Sheet
]
let n = 0
const buatId = () => `uuid-${++n}`
const cek = (jenis, csv, barang = ADA) => {
  const t = bacaTabel(csv, jenis)
  expect(t.galat).toBeUndefined()
  return periksa(jenis, t, barang, { buatId })
}
const status = (h) => h.map((x) => x.status)

describe('bacaTabel', () => {
  it('kolom wajib tidak ada = galat yang menyebut kolomnya', () => {
    expect(bacaTabel('nama;satuan\nA;pcs', 'barang').galat).toMatch(/harga_jual, harga_modal/)
  })
  it('judul tidak peka huruf besar, spasi, atau garis bawah; alias stok', () => {
    const t = bacaTabel('Nama Barang;Satuan;Harga Jual;harga-modal;Stok\nA;pcs;1;1;5', 'barang')
    expect(t.galat).toMatch(/nama/) // "Nama Barang" bukan "nama": tidak dikenal
    const t2 = bacaTabel('NAMA;Satuan;Harga Jual;harga-modal;Stok\nA;pcs;1;1;5', 'barang')
    expect(t2.baris[0].sel).toMatchObject({ nama: 'A', harga_jual: '1', stok_awal: '5' })
  })
  it('kolom tidak dikenal diabaikan dengan peringatan; kolom kembar ditolak', () => {
    expect(bacaTabel('nama;satuan;harga_jual;harga_modal;warna\nA;pcs;1;1;merah', 'barang').peringatan[0]).toMatch(/warna/)
    expect(bacaTabel('nama;nama;satuan;harga_jual;harga_modal\nA;A;pcs;1;1', 'barang').galat).toMatch(/dua kali/)
  })
  it('hanya judul, berkas kosong, dan lebih dari 2.000 baris ditolak', () => {
    expect(bacaTabel('nama;satuan;harga_jual;harga_modal', 'barang').galat).toMatch(/tidak ada data/)
    expect(bacaTabel('', 'barang').galat).toMatch(/kosong/)
    const besar = 'nama;satuan;harga_jual;harga_modal\n' + Array.from({ length: BATAS_BARIS + 1 }, (_, i) => `B${i};pcs;1;1`).join('\n')
    expect(bacaTabel(besar, 'barang').galat).toMatch(/2000/)
    const pas = 'nama;satuan;harga_jual;harga_modal\n' + Array.from({ length: BATAS_BARIS }, (_, i) => `B${i};pcs;1;1`).join('\n')
    expect(bacaTabel(pas, 'barang').baris.length).toBe(BATAS_BARIS)
  })
  it('stok dan masuk butuh salah satu dari id, kode, nama', () => {
    expect(bacaTabel('stok_baru\n5', 'stok').galat).toMatch(/kode, nama, atau id/)
    expect(bacaTabel('kode;stok\nX;5', 'stok').baris[0].sel.stok_baru).toBe('5')
  })
  it('templat berisi baris judul saja dan bisa dibaca kembali', () => {
    for (const j of ['barang', 'stok', 'masuk']) {
      const baris = bacaCsv(templatCsv(j)).baris
      expect(baris.length).toBe(1)
    }
  })
})

describe('pratinjau Barang', () => {
  const H = 'nama;kategori;satuan;harga_jual;harga_modal;stok_awal;batas_minimum;aktif;kode;id\n'
  it('mengklasifikasi baru, diperbarui, sama, dan bermasalah dalam satu berkas', () => {
    const h = cek('barang', H +
      'Roti;Makanan;pcs;3.000;2000;12;2;ya;;\n' + // baru
      'Kopi Susu;Minuman;pcs;1500;500;;;;;\n' + // diperbarui (harga jual) via nama
      'Teh Botol;;pcs;5000;3500;;;;;\n' + // sama via nama (kolom kosong = tidak diubah)
      'Mie;;pcs;abc;1;;;;;\n' + // bermasalah
      ';;pcs;1;1;;;;;\n') // nama kosong
    expect(status(h)).toEqual(['baru', 'diperbarui', 'sama', 'bermasalah', 'bermasalah'])
    expect(h[0].kirim).toMatchObject({ baru: true, harga_jual: 3000, stok_awal: 12, batas_minimum: 2, id: 'uuid-' + n })
    expect(h[1].perubahan).toEqual(['harga_jual'])
    expect(h[1].kirim).toMatchObject({ baru: false, id: 'id-Kopi Susu', stok_awal: 0, kategori: 'Minuman', batas_minimum: null, aktif: null })
    expect(h[3].alasan).toMatch(/Harga jual/)
    expect(ringkasan(h)).toEqual({ baru: 1, diperbarui: 1, sama: 1, bermasalah: 2 })
    expect(barisKirim(h).length).toBe(2)
  })
  it('mengenali barang lewat id, lalu kode, lalu nama', () => {
    const h = cek('barang', H +
      'Kopi Baru;;pcs;1000;500;;;;;id-Kopi Susu\n' + // id menang atas nama: ganti nama
      'Teh Lain;;pcs;5000;3500;;;;TEH-1;\n' + // kode cocok -> Teh Botol diganti nama
      'Bohong;;pcs;1;1;;;;;id-tidak-ada\n')
    expect(h[0]).toMatchObject({ status: 'diperbarui', perubahan: ['nama'] })
    expect(h[0].kirim.id).toBe('id-Kopi Susu')
    expect(h[1]).toMatchObject({ status: 'diperbarui' })
    expect(h[1].kirim.id).toBe('id-Teh Botol')
    expect(h[2].status).toBe('bermasalah')
  })
  it('nama kembar di Sheet, kode dipakai barang lain, nama dipakai barang lain, dan kode kembar di berkas', () => {
    const h = cek('barang', H +
      'Gula;;pcs;1;1;;;;;\n' + // nama kembar di Sheet
      'Barang X;;pcs;1;1;;;;8991111;\n' + // kode milik Kopi Susu -> cocok sebagai update Kopi Susu, tapi nama beda = rename
      'Baru A;;pcs;1;1;;;;K-0001;\n' +
      'Baru B;;pcs;1;1;;;;k-0001;\n' + // kode kembar (huruf kecil) di berkas
      'Baru A;;pcs;2;2;;;;;\n' + // nama kembar di berkas
      'Teh Botol;;pcs;1;1;;;;8991111;id-Teh Botol\n') // kode Kopi dipakai barang lain
    expect(h[0].alasan).toMatch(/Nama kembar di Sheet/)
    expect(h[1].status).toBe('diperbarui')
    expect(h[3].alasan).toMatch(/kembar dengan baris 4/)
    expect(h[4].alasan).toMatch(/Nama kembar dengan baris 4/)
    expect(h[5].alasan).toMatch(/dipakai barang "Kopi Susu"/)
  })
  it('stok_awal diabaikan untuk barang yang sudah ada dan diberi catatan; dua baris untuk barang yang sama ditolak', () => {
    const h = cek('barang', H + 'Kopi Susu;;pcs;1000;500;99;;;;\nKopi Susu;;pcs;1000;500;;;;;\n')
    expect(h[0].kirim.stok_awal).toBe(0)
    expect(h[0].catatan).toMatch(/diabaikan/)
    expect(h[1].alasan).toMatch(/sama dengan baris 2/)
  })
  it('awalan rumus, panjang, kode tidak sah, dan aktif tidak sah ditolak', () => {
    const h = cek('barang', H +
      '=HYPERLINK("x");;pcs;1;1;;;;;\n' +
      '+Kopi;;pcs;1;1;;;;;\n' +
      '@Teh;;pcs;1;1;;;;;\n' +
      '-Gula;;pcs;1;1;;;;;\n' +
      `${'x'.repeat(101)};;pcs;1;1;;;;;\n` +
      'A1;;pcs;1;1;;;;a b;\n' +
      'A2;;pcs;1;1;;;;=ab123;\n' +
      'A3;;pcs;1;1;;;mungkin;;\n' +
      'A4;;pcs;1;1;;;;K1|K2|K3|K4|K5|K6;\n')
    expect(status(h)).toEqual(Array(9).fill('bermasalah'))
    expect(h[0].alasan).toMatch(/rumus/)
    expect(h[3].alasan).toMatch(/rumus/)
    expect(h[7].alasan).toMatch(/ya atau tidak/)
    expect(h[8].alasan).toMatch(/Paling banyak 5/)
  })
  it('kode "0123" dan banyak kode dipertahankan sebagai teks', () => {
    const h = cek('barang', H + 'Baru Z;;pcs;1;1;;;;0123|1E5;\n')
    expect(h[0].kirim.kode).toEqual(['0123', '1E5'])
  })
  it('uang desimal ditolak, "Rp" dan titik ribuan diterima', () => {
    const h = cek('barang', H + 'M1;;pcs;1500,50;1;;;;;\nM2;;pcs;Rp1.500;Rp 1.000;;;;;\n')
    expect(h.map((x) => x.status)).toEqual(['bermasalah', 'baru'])
    expect(h[1].kirim).toMatchObject({ harga_jual: 1500, harga_modal: 1000 })
  })
  it('perubahan aktif dan batas dihitung hanya bila diisi', () => {
    const h = cek('barang', H + 'Kopi Susu;;pcs;1000;500;;5;tidak;;\n')
    expect(h[0].perubahan.sort()).toEqual(['aktif', 'batas_minimum'])
  })
})

describe('pratinjau Stok dan Barang masuk', () => {
  it('Stok: sama, diperbarui dengan stok lama, tidak ditemukan, kembar, dan negatif', () => {
    const h = cek('stok', 'kode;nama;stok_baru\n8991111;;20\n;Teh Botol;7\n;Tidak Ada;1\n8992222;;9\n;Kopi Susu;-1\n;Kopi Susu;3\n')
    expect(status(h)).toEqual(['sama', 'diperbarui', 'bermasalah', 'bermasalah', 'bermasalah', 'bermasalah'])
    expect(h[1].kirim).toMatchObject({ id_barang: 'id-Teh Botol', stok_lama: 10, stok_baru: 7 })
    expect(h[3].alasan).toMatch(/sama dengan baris 3/) // kode 8992222 = Teh Botol, sudah di baris 3
    expect(h[2].alasan).toMatch(/tidak ditemukan/)
  })
  it('Barang masuk: tanpa modal memakai modal sekarang (null), jumlah harus >= 1, barang tak dikenal bermasalah', () => {
    const h = cek('masuk', 'kode;nama;jumlah;harga_modal\n8991111;;5;\n;Teh Botol;3;4.000\n;Teh Botol;0;\n;Hantu;1;\n8991111;;2;\n')
    expect(status(h)).toEqual(['diperbarui', 'diperbarui', 'bermasalah', 'bermasalah', 'diperbarui'])
    expect(h[0].kirim.harga_modal).toBeNull()
    expect(h[1].kirim).toMatchObject({ jumlah: 3, harga_modal: 4000 })
    expect(h[1].perubahan[1]).toMatch(/modal/)
    expect(h[0].kirim.id).not.toBe(h[4].kirim.id) // tiap baris punya id catatan sendiri
  })
})

describe('keluaran', () => {
  it('csvBermasalah memuat judul asli + alasan dan mengamankan rumus', () => {
    const csv = 'nama;satuan;harga_jual;harga_modal\n=CMD();pcs;1;1\nOK;pcs;1;1\n'
    const t = bacaTabel(csv, 'barang')
    const h = periksa('barang', t, ADA, { buatId })
    const hasil = bacaCsv(csvBermasalah(t, h)).baris
    expect(hasil[0]).toEqual(['nama', 'satuan', 'harga_jual', 'harga_modal', 'alasan_bermasalah'])
    expect(hasil.length).toBe(2)
    expect(hasil[1][0]).toBe("'=CMD()")
  })
  it('csvEkspor memuat semua kolom dan bisa diimpor kembali tanpa perubahan', () => {
    const teks = csvEkspor(ADA.slice(0, 2))
    const baris = bacaCsv(teks).baris
    expect(baris[0]).toEqual(['id', 'nama', 'kategori', 'satuan', 'harga_jual', 'harga_modal', 'stok', 'batas_minimum', 'aktif', 'kode'])
    expect(baris[2][9]).toBe('8992222|TEH-1')
    const h = cek('barang', teks)
    expect(status(h)).toEqual(['sama', 'sama'])
  })
  it('amankanSel menolak rumus tetapi membiarkan angka negatif', () => {
    expect(amankanSel('=1+1')).toBe("'=1+1")
    expect(amankanSel('@x')).toBe("'@x")
    expect(amankanSel('-5')).toBe('-5')
    expect(amankanSel('Kopi')).toBe('Kopi')
  })
})

describe('bagi dan kirimImpor', () => {
  const baris = Array.from({ length: 250 }, (_, i) => ({ no: i + 2 }))
  const sukses = (d) => ({ ok: true, data: { hasil: d.baris.map((b) => ({ no: b.no, status: 'baru' })) } })
  it('membagi per 100 baris', () => expect(bagi(baris).map((p) => p.length)).toEqual([100, 100, 50]))
  it('mengirim berurutan dan melaporkan kemajuan', async () => {
    const kirim = vi.fn(async (d) => sukses(d))
    const maju = vi.fn()
    const r = await kirimImpor({ jenis: 'barang', berkas: 'a.csv', baris, kirim, saatKemajuan: maju })
    expect(kirim).toHaveBeenCalledTimes(3)
    expect(r.hasil.size).toBe(250)
    expect(r.sisa).toEqual([])
    expect(maju).toHaveBeenLastCalledWith({ selesai: 3, total: 3, baris: 250 })
  })
  it('potongan yang gagal karena jaringan diulang dengan baris yang sama lalu berhasil', async () => {
    const lihat = []
    let panggilan = 0
    const kirim = async (d) => {
      lihat.push(d.baris.map((b) => b.no).join(',').slice(0, 20))
      return ++panggilan === 2 ? { ok: false, jaringan: true, galat: 'Tidak ada koneksi' } : sukses(d)
    }
    const r = await kirimImpor({ jenis: 'barang', berkas: 'a.csv', baris, kirim, tunggu: async () => {} })
    expect(r.sisa).toEqual([])
    expect(lihat[1]).toBe(lihat[2]) // potongan kedua dikirim ulang persis sama
    expect(r.hasil.size).toBe(250)
  })
  it('menyerah setelah 3 kali gagal: berhenti, sisa = baris yang belum terkonfirmasi', async () => {
    let panggilan = 0
    const kirim = async (d) => (++panggilan > 1 ? { ok: false, galat: 'Server sibuk. Coba lagi.' } : sukses(d))
    const r = await kirimImpor({ jenis: 'barang', berkas: 'a.csv', baris, kirim, tunggu: async () => {} })
    expect(panggilan).toBe(1 + 3)
    expect(r.hasil.size).toBe(100)
    expect(r.sisa.length).toBe(150)
    expect(r.berhenti).toMatch(/sibuk/)
  })
  it('galat yang bukan jaringan atau sibuk (misalnya batas demo) berhenti tanpa mengulang', async () => {
    const kirim = vi.fn(async () => ({ ok: false, galat: 'Batas demo tercapai' }))
    const r = await kirimImpor({ jenis: 'barang', berkas: 'a.csv', baris, kirim, tunggu: async () => {} })
    expect(kirim).toHaveBeenCalledTimes(1)
    expect(r.sisa.length).toBe(250)
  })
  it('alasan hanya ikut dikirim bila diisi', async () => {
    const kirim = vi.fn(async (d) => sukses(d))
    await kirimImpor({ jenis: 'stok', berkas: 'a.csv', alasan: 'Hitung fisik', baris: baris.slice(0, 3), kirim })
    expect(kirim.mock.calls[0][0]).toMatchObject({ jenis: 'stok', alasan: 'Hitung fisik' })
    await kirimImpor({ jenis: 'barang', berkas: 'a.csv', baris: baris.slice(0, 3), kirim })
    expect(kirim.mock.calls[1][0].alasan).toBeUndefined()
  })
})
